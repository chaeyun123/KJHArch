"use client";

import { useEffect, useState } from "react";
import type { Folder, Photo } from "@/lib/types";
import {
  browserCanShow,
  formatBytes,
  formatDuration,
  formatExposure,
  formatLocal,
  formatUtc,
  mediaUrl,
  originalUrl,
} from "@/lib/format";

interface Props {
  photo: Photo;
  list: Photo[];
  folders: Folder[];
  isAdmin: boolean;
  onClose: () => void;
  onNavigate: (p: Photo) => void;
  onChange: (p: Photo) => void;
  onDeleted: (id: string) => void;
  onMove: (id: string, folderId: string) => Promise<boolean>;
  notify: (msg: string) => void;
}

async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error ?? `오류 ${res.status}`);
  return data;
}

export default function PhotoModal({ photo, list, folders, isAdmin, onClose, onNavigate, onChange, onDeleted, onMove, notify }: Props) {
  const idx = list.findIndex((p) => p.id === photo.id);
  const prev = idx > 0 ? list[idx - 1] : null;
  const next = idx >= 0 && idx < list.length - 1 ? list[idx + 1] : null;
  const [showInfo, setShowInfo] = useState(true);
  const [editing, setEditing] = useState(false);
  const [memo, setMemo] = useState(photo.description);
  const [tagText, setTagText] = useState(photo.tags.join(", "));
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    setEditing(false);
    setMemo(photo.description);
    setTagText(photo.tags.join(", "));
    setLoaded(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photo.id]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).closest("input, textarea")) return;
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && prev) onNavigate(prev);
      if (e.key === "ArrowRight" && next) onNavigate(next);
    };
    window.addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
    };
  }, [prev, next, onClose, onNavigate]);

  // 스와이프로 넘기기 (휴대폰)
  const [touchX, setTouchX] = useState<number | null>(null);

  const toggleLike = async () => {
    const liked = !photo.liked;
    onChange({ ...photo, liked });
    try {
      onChange(await api<Photo>(`/api/photos/${photo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ liked }),
      }));
    } catch (e) {
      onChange({ ...photo, liked: !liked });
      notify((e as Error).message);
    }
  };

  const save = async () => {
    setBusy(true);
    try {
      const tags = tagText.split(/[,\n]/).map((t) => t.trim()).filter(Boolean);
      onChange(await api<Photo>(`/api/photos/${photo.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ description: memo, tags }),
      }));
      setEditing(false);
      notify("저장했습니다.");
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!confirm(`"${photo.name}" 을(를) 삭제할까요?\n구글 드라이브 휴지통으로 이동하며, 30일 안에 드라이브에서 복구할 수 있습니다.`)) return;
    setBusy(true);
    try {
      await api(`/api/photos/${photo.id}`, { method: "DELETE" });
      notify("휴지통으로 옮겼습니다.");
      onDeleted(photo.id);
    } catch (e) {
      notify((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const copyLink = async () => {
    await navigator.clipboard.writeText(window.location.href);
    notify("이 사진 링크를 복사했습니다. 받는 사람은 사이트 비밀번호가 있어야 볼 수 있어요.");
  };

  const folderName = folders.find((f) => f.id === photo.folderId)?.name ?? "(폴더 없음)";
  const exposure = [
    formatExposure(photo.exposureTime),
    photo.aperture ? `f/${photo.aperture}` : null,
    photo.iso ? `ISO ${photo.iso}` : null,
    photo.focalLength ? `${photo.focalLength}mm` : null,
  ].filter(Boolean).join(" · ");

  const rows: [string, string | null][] = [
    ["촬영일", photo.takenTime ? formatLocal(photo.takenTime) : "정보 없음"],
    ["업로드일", formatUtc(photo.createdTime)],
    ["수정일", formatUtc(photo.modifiedTime)],
    ["폴더", folderName],
    ["파일 이름", photo.name],
    ["형식", photo.mimeType],
    ["크기", formatBytes(photo.size)],
    ["해상도", photo.width && photo.height ? `${photo.width} × ${photo.height}` : null],
    ["길이", formatDuration(photo.durationMs)],
    ["카메라", photo.camera],
    ["렌즈", photo.lens],
    ["노출", exposure || null],
    ["플래시", photo.flash == null ? null : photo.flash ? "사용" : "사용 안 함"],
  ];

  return (
    <div className="modal" role="dialog" aria-modal="true" aria-label={photo.name}>
      <div className="modal-top">
        <button className="ghost" onClick={onClose}>✕ 닫기</button>
        <span className="modal-count">{idx >= 0 ? `${idx + 1} / ${list.length}` : ""}</span>
        <div className="modal-actions">
          <button className={`ghost like ${photo.liked ? "on" : ""}`} onClick={toggleLike} title="준휘pick!">
            {photo.liked ? "♥" : "♡"} pick
          </button>
          <a className="button ghost" href={originalUrl(photo.id)} download>⬇ 다운로드</a>
          <button className="ghost" onClick={copyLink}>🔗 링크</button>
          <button className="ghost" onClick={() => setShowInfo(!showInfo)}>ⓘ 정보</button>
          {isAdmin && (
            <select
              className="move-select"
              value=""
              disabled={busy}
              onChange={async (e) => {
                const target = e.target.value;
                if (!target) return;
                setBusy(true);
                await onMove(photo.id, target);
                setBusy(false);
              }}
              title="다른 폴더로 이동"
            >
              <option value="">📁 이동</option>
              {folders.filter((f) => f.id !== photo.folderId).map((f) => (
                <option key={f.id} value={f.id}>{f.name}</option>
              ))}
            </select>
          )}
          {isAdmin && <button className="ghost danger" onClick={remove} disabled={busy}>🗑 삭제</button>}
        </div>
      </div>

      <div className={`modal-body ${showInfo ? "with-info" : ""}`}>
        <div
          className="stage"
          onClick={(e) => e.target === e.currentTarget && onClose()}
          onTouchStart={(e) => setTouchX(e.touches[0].clientX)}
          onTouchEnd={(e) => {
            if (touchX == null) return;
            const dx = e.changedTouches[0].clientX - touchX;
            if (dx > 60 && prev) onNavigate(prev);
            if (dx < -60 && next) onNavigate(next);
            setTouchX(null);
          }}
        >
          {prev && <button className="nav prev" onClick={() => onNavigate(prev)} aria-label="이전">‹</button>}
          {photo.isVideo ? (
            <video key={photo.id} src={originalUrl(photo.id, true)} controls playsInline poster={photo.hasThumbnail ? mediaUrl(photo.id, 1600) : undefined} />
          ) : (
            <>
              {!loaded && photo.hasThumbnail && (
                // 원본을 받는 동안 작은 썸네일을 먼저 보여준다
                // eslint-disable-next-line @next/next/no-img-element
                <img className="preview" src={mediaUrl(photo.id, 400)} alt="" />
              )}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                key={photo.id}
                className={loaded ? "" : "loading"}
                src={browserCanShow(photo.mimeType) ? originalUrl(photo.id, true) : mediaUrl(photo.id, 2400)}
                alt={photo.name}
                onLoad={() => setLoaded(true)}
              />
            </>
          )}
          {next && <button className="nav next" onClick={() => onNavigate(next)} aria-label="다음">›</button>}
        </div>

        {showInfo && (
          <aside className="info">
            <dl>
              {rows.filter(([, v]) => v).map(([k, v]) => (
                <div key={k}>
                  <dt>{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
            </dl>

            <div className="memo">
              <div className="memo-head">
                <h4>메모 · 태그</h4>
                {isAdmin && !editing && <button className="link" onClick={() => {
                  setMemo(photo.description);
                  setTagText(photo.tags.join(", "));
                  setEditing(true);
                }}>편집</button>}
              </div>
              {editing ? (
                <>
                  <textarea value={memo} onChange={(e) => setMemo(e.target.value)} rows={5} placeholder="이 사진에 대한 메모나 설명" />
                  <input value={tagText} onChange={(e) => setTagText(e.target.value)} placeholder="태그 (쉼표로 구분: 가족, 여행, 제주)" />
                  <div className="row">
                    <button onClick={save} disabled={busy}>{busy ? "저장 중…" : "저장"}</button>
                    <button className="ghost" onClick={() => setEditing(false)} disabled={busy}>취소</button>
                  </div>
                </>
              ) : (
                <>
                  {photo.description ? <p className="memo-text">{photo.description}</p> : <p className="muted">메모가 없습니다.</p>}
                  {photo.tags.length > 0 && (
                    <div className="tags">
                      {photo.tags.map((t) => <span key={t} className="tag">#{t}</span>)}
                    </div>
                  )}
                </>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
