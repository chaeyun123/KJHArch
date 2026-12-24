"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Library, Photo } from "@/lib/types";
import { SORT_LABELS, sortPhotos, type SortKey } from "@/lib/format";
import PhotoGrid from "./PhotoGrid";
import CalendarView from "./CalendarView";
import FoldersView from "./FoldersView";
import PhotoModal, { NEW_FOLDER } from "./PhotoModal";
import UploadDialog, { isMedia } from "./UploadDialog";
import { Loading } from "./BaseballIcons";
import VisitsView from "./VisitsView";

type Tab = "gallery" | "calendar" | "folders" | "likes" | "visits";
const TABS: { id: Tab; label: string; adminOnly?: boolean }[] = [
  { id: "gallery", label: "갤러리" },
  { id: "calendar", label: "캘린더" },
  { id: "folders", label: "폴더" },
  { id: "likes", label: "준휘pick!" },
  { id: "visits", label: "기록", adminOnly: true },
];

// 섞기용: 같은 seed 면 같은 순서가 나오도록 (새로고침 전까지 순서 유지)
function shuffleKey(id: string, seed: number) {
  let h = seed | 0;
  for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 2654435761);
  return (h ^ (h >>> 15)) >>> 0;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  if (res.status === 401) {
    window.location.href = "/login";
    throw new Error("로그인이 필요합니다.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `오류 ${res.status}`);
  return data;
}

function matches(p: Photo, q: string) {
  if (!q) return true;
  const s = q.toLowerCase();
  return (
    p.name.toLowerCase().includes(s) ||
    p.description.toLowerCase().includes(s) ||
    p.tags.some((t) => t.toLowerCase().includes(s.replace(/^#/, "")))
  );
}

export default function ArchiveApp() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();

  const tab = (params.get("tab") as Tab) || "gallery";
  const folderId = params.get("folder");
  const photoId = params.get("photo");
  const sort = (params.get("sort") as SortKey) || "taken-desc";

  const [lib, setLib] = useState<Library | null>(null);
  const [role, setRole] = useState<"admin" | "viewer" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [query, setQuery] = useState("");
  const [toast, setToast] = useState<string | null>(null);
  const [upload, setUpload] = useState<{ files: File[] } | null>(null);
  const [pageDrag, setPageDrag] = useState(false);
  const [seed, setSeed] = useState(() => Math.floor(Math.random() * 1e9));
  const [selectMode, setSelectMode] = useState(false);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const isAdmin = role === "admin";

  const setParams = useCallback(
    (patch: Record<string, string | null>, push = false) => {
      const next = new URLSearchParams(params.toString());
      for (const [k, v] of Object.entries(patch)) {
        if (v == null) next.delete(k);
        else next.set(k, v);
      }
      const url = `${pathname}${next.size ? `?${next}` : ""}`;
      if (push) router.push(url, { scroll: false });
      else router.replace(url, { scroll: false });
    },
    [params, pathname, router],
  );

  const load = useCallback(async (refresh = false) => {
    setLoading(true);
    try {
      setLib(await api<Library>(`/api/photos${refresh ? "?refresh=1" : ""}`));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    api<{ role: "admin" | "viewer" | null }>("/api/me")
      .then((r) => {
        setRole(r.role);
        // 방문 기록: 같은 창에서는 한 번만
        if (r.role === "viewer" && !sessionStorage.getItem("hwilog_visited")) {
          sessionStorage.setItem("hwilog_visited", "1");
          fetch("/api/visits", { method: "POST" }).catch(() => {});
        }
      })
      .catch(() => {});
  }, [load]);

  const notify = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((t) => (t === msg ? null : t)), 3500);
  }, []);

  const photos = useMemo(() => lib?.photos ?? [], [lib]);
  const folders = useMemo(() => lib?.folders ?? [], [lib]);
  const currentFolder = folders.find((f) => f.id === folderId) ?? null;

  // 현재 화면에 보이는 사진 목록 (모달의 이전/다음도 이 순서를 따른다)
  const visible = useMemo(() => {
    let list = photos;
    if (tab === "likes") list = list.filter((p) => p.liked);
    if (tab === "folders") list = currentFolder ? list.filter((p) => p.folderId === currentFolder.id) : [];
    if (tab !== "calendar") list = list.filter((p) => matches(p, query));
    // 갤러리는 날짜 순서 없이 무작위로
    if (tab === "gallery") return [...list].sort((a, b) => shuffleKey(a.id, seed) - shuffleKey(b.id, seed));
    return sortPhotos(list, tab === "calendar" ? "taken-asc" : sort);
  }, [photos, tab, currentFolder, query, sort, seed]);

  // 탭이나 폴더를 바꾸면 선택 모드는 끈다
  useEffect(() => {
    setSelectMode(false);
    setSelectedIds(new Set());
  }, [tab, folderId]);

  const toggleSelect = useCallback((p: Photo) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(p.id)) next.delete(p.id);
      else next.add(p.id);
      return next;
    });
  }, []);

  /** 사진을 다른 폴더로 옮긴다 (모달과 선택 모드에서 같이 씀) */
  const moveTo = useCallback(
    async (ids: string[], targetId: string) => {
      if (!ids.length) return false;
      let target = lib?.folders.find((f) => f.id === targetId);
      // "새 폴더 만들어서 이동" 을 고르면 먼저 폴더를 만든다
      if (targetId === NEW_FOLDER) {
        const name = prompt("새 폴더 이름");
        if (!name?.trim()) return false;
        try {
          const f = await api<{ id: string; name: string; createdTime: string }>("/api/folders", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ name }),
          });
          setLib((prev) => prev && { ...prev, folders: [...prev.folders, f].sort((a, b) => a.name.localeCompare(b.name, "ko")) });
          target = f;
          targetId = f.id;
        } catch (e) {
          notify((e as Error).message);
          return false;
        }
      }
      if (!target) return false;
      setBusy(true);
      try {
        await api("/api/photos/move", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ ids, folderId: targetId }),
        });
        const set = new Set(ids);
        setLib((prev) => prev && { ...prev, photos: prev.photos.map((p) => (set.has(p.id) ? { ...p, folderId: targetId } : p)) });
        notify(`${ids.length}개를 "${target.name}" 폴더로 옮겼습니다.`);
        return true;
      } catch (e) {
        notify((e as Error).message);
        return false;
      } finally {
        setBusy(false);
      }
    },
    [lib, notify],
  );

  const moveSelected = async (targetId: string) => {
    if (await moveTo([...selectedIds], targetId)) {
      setSelectedIds(new Set());
      setSelectMode(false);
    }
  };

  const deleteSelected = async () => {
    const ids = [...selectedIds];
    if (!ids.length) return;
    if (!confirm(`선택한 ${ids.length}개를 삭제할까요?\n구글 드라이브 휴지통으로 이동하며, 30일 안에 복구할 수 있습니다.`)) return;
    setBusy(true);
    const done: string[] = [];
    for (const id of ids) {
      try {
        await api(`/api/photos/${id}`, { method: "DELETE" });
        done.push(id);
      } catch (e) {
        notify((e as Error).message);
        break;
      }
    }
    const set = new Set(done);
    setLib((prev) => prev && { ...prev, photos: prev.photos.filter((p) => !set.has(p.id)) });
    setSelectedIds(new Set());
    setSelectMode(false);
    setBusy(false);
    if (done.length) notify(`${done.length}개를 휴지통으로 옮겼습니다.`);
  };

  const selected = photoId ? photos.find((p) => p.id === photoId) ?? null : null;

  const replacePhoto = useCallback((p: Photo) => {
    setLib((prev) => prev && { ...prev, photos: prev.photos.map((x) => (x.id === p.id ? p : x)) });
  }, []);

  const openPhoto = useCallback((p: Photo) => setParams({ photo: p.id }, !photoId), [setParams, photoId]);
  const closePhoto = useCallback(() => setParams({ photo: null }), [setParams]);

  const onDeleted = (id: string) => {
    const idx = visible.findIndex((p) => p.id === id);
    const next = visible[idx + 1] ?? visible[idx - 1] ?? null;
    setLib((prev) => prev && { ...prev, photos: prev.photos.filter((p) => p.id !== id) });
    setParams({ photo: next ? next.id : null });
  };

  const createFolder = async () => {
    const name = prompt("새 폴더 이름");
    if (!name?.trim()) return;
    try {
      const f = await api<{ id: string; name: string; createdTime: string }>("/api/folders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      setLib((prev) => prev && { ...prev, folders: [...prev.folders, f].sort((a, b) => a.name.localeCompare(b.name, "ko")) });
      setParams({ tab: "folders", folder: f.id });
      notify(`"${f.name}" 폴더를 만들었습니다.`);
    } catch (e) {
      notify((e as Error).message);
    }
  };

  const renameFolder = async () => {
    if (!currentFolder) return;
    const name = prompt("폴더 이름 바꾸기", currentFolder.name);
    if (!name?.trim() || name === currentFolder.name) return;
    try {
      await api(`/api/folders/${currentFolder.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });
      setLib((prev) => prev && { ...prev, folders: prev.folders.map((f) => (f.id === currentFolder.id ? { ...f, name: name.trim() } : f)) });
    } catch (e) {
      notify((e as Error).message);
    }
  };

  const deleteFolder = async () => {
    if (!currentFolder) return;
    const count = photos.filter((p) => p.folderId === currentFolder.id).length;
    if (!confirm(`"${currentFolder.name}" 폴더와 안의 사진 ${count}개를 삭제할까요?\n구글 드라이브 휴지통으로 이동하며, 30일 안에 복구할 수 있습니다.`)) return;
    try {
      await api(`/api/folders/${currentFolder.id}`, { method: "DELETE" });
      setLib((prev) => prev && {
        ...prev,
        folders: prev.folders.filter((f) => f.id !== currentFolder.id),
        photos: prev.photos.filter((p) => p.folderId !== currentFolder.id),
      });
      setParams({ folder: null });
      notify("폴더를 휴지통으로 옮겼습니다.");
    } catch (e) {
      notify((e as Error).message);
    }
  };

  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    notify("링크를 복사했습니다. 받는 사람은 사이트 비밀번호를 입력하면 볼 수 있어요.");
  };

  const logout = async () => {
    await fetch("/api/logout", { method: "POST" });
    window.location.href = "/login";
  };

  // 관리자는 화면 아무 곳에나 파일을 끌어다 놓아도 업로드 창이 열린다
  useEffect(() => {
    if (!isAdmin) return;
    const over = (e: DragEvent) => {
      if (e.dataTransfer?.types.includes("Files") && !upload) {
        e.preventDefault();
        setPageDrag(true);
      }
    };
    const leave = (e: DragEvent) => {
      if (!e.relatedTarget) setPageDrag(false);
    };
    const drop = (e: DragEvent) => {
      setPageDrag(false);
      if (upload || !e.dataTransfer?.files.length) return;
      e.preventDefault();
      const files = [...e.dataTransfer.files].filter(isMedia);
      if (files.length) setUpload({ files });
    };
    window.addEventListener("dragover", over);
    window.addEventListener("dragleave", leave);
    window.addEventListener("drop", drop);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("dragleave", leave);
      window.removeEventListener("drop", drop);
    };
  }, [isAdmin, upload]);

  const showToolbar = tab === "gallery" || tab === "likes" || (tab === "folders" && currentFolder);
  const gridProps = { selectMode, selectedIds, onToggle: toggleSelect, onOpen: openPhoto, sort };

  return (
    <div className="app">
      <header className="topbar">
        <h1 className="brand" onClick={() => setParams({ tab: null, folder: null, photo: null })}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/logo.png" alt="" width={36} height={36} />
          HWI:LOG
        </h1>
        <nav className="tabs">
          {TABS.filter((t) => !t.adminOnly || isAdmin).map((t) => (
            <button
              key={t.id}
              className={tab === t.id ? "active" : ""}
              onClick={() => setParams({ tab: t.id === "gallery" ? null : t.id, folder: null, photo: null })}
            >
              {t.label}
              {t.id === "likes" && photos.some((p) => p.liked) && <span className="count">{photos.filter((p) => p.liked).length}</span>}
            </button>
          ))}
        </nav>
        <div className="top-actions">
          {isAdmin && <button onClick={() => setUpload({ files: [] })}>＋ 올리기</button>}
          <button className="ghost" onClick={logout}>
            로그아웃
          </button>
        </div>
      </header>

      <main>
        {error && (
          <div className="error-box">
            <b>사진을 불러오지 못했습니다.</b>
            <p>{error}</p>
            <button onClick={() => load(true)}>다시 시도</button>
          </div>
        )}

        {tab === "folders" && currentFolder && (
          <div className="folder-head">
            <button className="ghost" onClick={() => setParams({ folder: null })}>‹ 폴더 목록</button>
            <h2>{currentFolder.name}</h2>
            <div className="row">
              <button className="ghost" onClick={copyLink}>🔗 폴더 링크</button>
              {isAdmin && (
                <>
                  <button onClick={() => setUpload({ files: [] })}>＋ 이 폴더에 올리기</button>
                  <button className="ghost" onClick={renameFolder}>이름 바꾸기</button>
                  <button className="ghost danger" onClick={deleteFolder}>폴더 삭제</button>
                </>
              )}
            </div>
          </div>
        )}

        {showToolbar && (
          <div className="toolbar">
            <input
              type="search"
              placeholder="파일 이름 · 메모 · #태그 검색"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
            {tab === "gallery" ? (
              // 섞기 버튼은 관리자만 (방문자는 들어올 때마다 새로 섞인 순서로 봄)
              isAdmin && (
                <button className="ghost" onClick={() => setSeed(Math.floor(Math.random() * 1e9))} title="다시 섞기">🔀 섞기</button>
              )
            ) : (
              <select value={sort} onChange={(e) => setParams({ sort: e.target.value === "taken-desc" ? null : e.target.value })}>
                {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                  <option key={k} value={k}>{SORT_LABELS[k]}</option>
                ))}
              </select>
            )}
            <span className="muted">{visible.length}개</span>
            {isAdmin && visible.length > 0 && (
              <button
                className={`ghost ${selectMode ? "active-toggle" : ""}`}
                onClick={() => {
                  setSelectMode(!selectMode);
                  setSelectedIds(new Set());
                }}
              >
                {selectMode ? "선택 취소" : "☑ 선택"}
              </button>
            )}
          </div>
        )}

        {selectMode && (
          <div className="select-bar">
            <b>{selectedIds.size}개 선택</b>
            <button className="link" onClick={() => setSelectedIds(new Set(visible.map((p) => p.id)))}>전체 선택</button>
            <select
              value=""
              disabled={!selectedIds.size || busy}
              onChange={(e) => e.target.value && moveSelected(e.target.value)}
            >
              <option value="">📁 폴더로 이동…</option>
              {folders.filter((f) => f.id !== currentFolder?.id).map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
              <option value={NEW_FOLDER}>＋ 새 폴더 만들어서 이동…</option>
            </select>
            <button className="ghost danger" disabled={!selectedIds.size || busy} onClick={deleteSelected}>🗑 삭제</button>
            {busy && <span className="muted">처리 중…</span>}
          </div>
        )}

        {!lib && !error && <Loading />}

        {lib && tab === "gallery" && (
          <PhotoGrid photos={visible} {...gridProps} grouped={false} emptyText={query ? "검색 결과가 없습니다." : isAdmin ? "아직 사진이 없습니다. 폴더를 만들고 사진을 올려 보세요." : "아직 사진이 없습니다."} />
        )}
        {lib && tab === "calendar" && <CalendarView photos={photos} onOpen={openPhoto} />}
        {lib && tab === "folders" && !currentFolder && (
          <FoldersView folders={folders} photos={photos} isAdmin={isAdmin} onOpenFolder={(id) => setParams({ folder: id })} onCreate={createFolder} />
        )}
        {lib && tab === "folders" && currentFolder && (
          <PhotoGrid photos={visible} {...gridProps} emptyText={query ? "검색 결과가 없습니다." : "이 폴더는 비어 있습니다."} />
        )}
        {tab === "visits" && isAdmin && <VisitsView />}
        {lib && tab === "likes" && (
          <PhotoGrid photos={visible} {...gridProps} emptyText="아직 pick한 사진이 없어요. 사진을 열고 ♡ pick 을 눌러 보세요." />
        )}
      </main>

      {selected && (
        <PhotoModal
          photo={selected}
          list={tab === "calendar" ? visible : visible.some((p) => p.id === selected.id) ? visible : [selected]}
          folders={folders}
          isAdmin={isAdmin}
          onClose={closePhoto}
          onNavigate={(p) => setParams({ photo: p.id })}
          onChange={replacePhoto}
          onDeleted={onDeleted}
          onMove={(id, target) => moveTo([id], target)}
          notify={notify}
        />
      )}

      {upload && (
        <UploadDialog
          folders={folders}
          initialFolderId={currentFolder?.id ?? null}
          initialFiles={upload.files}
          onClose={() => setUpload(null)}
          onUploaded={(count) => {
            load(true);
            if (count) {
              notify(`${count}개를 올렸어요. 미리보기는 잠시 뒤에 생겨요.`);
              // 드라이브가 미리보기를 만들 시간을 주고 한 번 더 새로고침
              window.setTimeout(() => load(true), 20000);
            }
          }}
        />
      )}

      {pageDrag && <div className="page-drop">여기에 놓으면 업로드 창이 열립니다</div>}
      {toast && <div className="toast" onClick={() => setToast(null)}>{toast}</div>}
    </div>
  );
}
