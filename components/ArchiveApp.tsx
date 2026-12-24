"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { Library, Photo } from "@/lib/types";
import { SORT_LABELS, sortPhotos, type SortKey } from "@/lib/format";
import PhotoGrid from "./PhotoGrid";
import CalendarView from "./CalendarView";
import FoldersView from "./FoldersView";
import PhotoModal from "./PhotoModal";
import UploadDialog, { isMedia } from "./UploadDialog";

type Tab = "gallery" | "calendar" | "folders" | "likes";
const TABS: { id: Tab; label: string }[] = [
  { id: "gallery", label: "갤러리" },
  { id: "calendar", label: "캘린더" },
  { id: "folders", label: "폴더" },
  { id: "likes", label: "좋아요" },
];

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
    api<{ role: "admin" | "viewer" | null }>("/api/me").then((r) => setRole(r.role)).catch(() => {});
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
    return sortPhotos(list, tab === "calendar" ? "taken-asc" : sort);
  }, [photos, tab, currentFolder, query, sort]);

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

  return (
    <div className="app">
      <header className="topbar">
        <h1 onClick={() => setParams({ tab: null, folder: null, photo: null })}>HWI:LOG</h1>
        <nav className="tabs">
          {TABS.map((t) => (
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
          <button className="ghost icon" onClick={() => load(true)} title="새로고침" disabled={loading}>
            {loading ? "…" : "⟳"}
          </button>
          {isAdmin && <button onClick={() => setUpload({ files: [] })}>＋ 올리기</button>}
          <button className="ghost" onClick={logout} title={isAdmin ? "관리자로 로그인됨" : "보기 전용으로 로그인됨"}>
            {isAdmin ? "관리자" : "보기"} · 로그아웃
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
            <select value={sort} onChange={(e) => setParams({ sort: e.target.value === "taken-desc" ? null : e.target.value })}>
              {(Object.keys(SORT_LABELS) as SortKey[]).map((k) => (
                <option key={k} value={k}>{SORT_LABELS[k]}</option>
              ))}
            </select>
            <span className="muted">{visible.length}개</span>
          </div>
        )}

        {!lib && !error && <p className="empty">불러오는 중…</p>}

        {lib && tab === "gallery" && (
          <PhotoGrid photos={visible} sort={sort} onOpen={openPhoto} emptyText={query ? "검색 결과가 없습니다." : isAdmin ? "아직 사진이 없습니다. 폴더를 만들고 사진을 올려 보세요." : "아직 사진이 없습니다."} />
        )}
        {lib && tab === "calendar" && <CalendarView photos={photos} onOpen={openPhoto} />}
        {lib && tab === "folders" && !currentFolder && (
          <FoldersView folders={folders} photos={photos} isAdmin={isAdmin} onOpenFolder={(id) => setParams({ folder: id })} onCreate={createFolder} />
        )}
        {lib && tab === "folders" && currentFolder && (
          <PhotoGrid photos={visible} sort={sort} onOpen={openPhoto} emptyText={query ? "검색 결과가 없습니다." : "이 폴더는 비어 있습니다."} />
        )}
        {lib && tab === "likes" && (
          <PhotoGrid photos={visible} sort={sort} onOpen={openPhoto} emptyText="좋아요한 사진이 없습니다. 사진을 열고 ♡ 를 눌러 보세요." />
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
          notify={notify}
        />
      )}

      {upload && (
        <UploadDialog
          folders={folders}
          initialFolderId={currentFolder?.id ?? null}
          initialFiles={upload.files}
          onClose={() => setUpload(null)}
          onUploaded={() => load(true)}
        />
      )}

      {pageDrag && <div className="page-drop">여기에 놓으면 업로드 창이 열립니다</div>}
      {toast && <div className="toast" onClick={() => setToast(null)}>{toast}</div>}
    </div>
  );
}
