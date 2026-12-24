"use client";

import { useEffect, useRef, useState } from "react";
import type { Folder } from "@/lib/types";
import { formatBytes } from "@/lib/format";

export const ACCEPT =
  "image/*,video/*,.heic,.heif,.dng,.cr2,.cr3,.nef,.arw,.orf,.rw2,.raf,.srw,.pef,.raw,.mov,.mp4,.m4v,.3gp,.avi,.mkv,.webm";

const EXT_MIME: Record<string, string> = {
  heic: "image/heic",
  heif: "image/heif",
  dng: "image/x-adobe-dng",
  cr2: "image/x-canon-cr2",
  cr3: "image/x-canon-cr3",
  nef: "image/x-nikon-nef",
  arw: "image/x-sony-arw",
  orf: "image/x-olympus-orf",
  rw2: "image/x-panasonic-rw2",
  raf: "image/x-fuji-raf",
  srw: "image/x-samsung-srw",
  pef: "image/x-pentax-pef",
  raw: "image/x-raw",
  mov: "video/quicktime",
  mp4: "video/mp4",
  m4v: "video/x-m4v",
  "3gp": "video/3gpp",
  avi: "video/x-msvideo",
  mkv: "video/x-matroska",
  webm: "video/webm",
};

function mimeOf(file: File) {
  if (file.type) return file.type;
  const ext = file.name.split(".").pop()?.toLowerCase() ?? "";
  return EXT_MIME[ext] ?? "application/octet-stream";
}

export function isMedia(file: File) {
  const mime = mimeOf(file);
  return mime.startsWith("image/") || mime.startsWith("video/");
}

interface Item {
  key: string;
  file: File;
  progress: number;
  status: "waiting" | "uploading" | "done" | "error";
  error?: string;
}

function uploadOne(item: Item, folderId: string, onProgress: (p: number) => void) {
  return new Promise<void>(async (resolve, reject) => {
    try {
      const res = await fetch("/api/upload", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: item.file.name, mimeType: mimeOf(item.file), size: item.file.size, folderId }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? "업로드 준비 실패");
      // 파일은 구글 드라이브로 바로 올린다
      const xhr = new XMLHttpRequest();
      xhr.open("PUT", data.url);
      xhr.setRequestHeader("Content-Type", mimeOf(item.file));
      xhr.upload.onprogress = (e) => e.lengthComputable && onProgress(e.loaded / e.total);
      xhr.onload = () => (xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`업로드 실패 (${xhr.status})`)));
      xhr.onerror = () => reject(new Error("네트워크 오류로 업로드하지 못했습니다."));
      xhr.send(item.file);
    } catch (e) {
      reject(e);
    }
  });
}

export default function UploadDialog({
  folders,
  initialFolderId,
  initialFiles,
  onClose,
  onUploaded,
}: {
  folders: Folder[];
  initialFolderId: string | null;
  initialFiles: File[];
  onClose: () => void;
  onUploaded: (count: number) => void;
}) {
  const [folderId, setFolderId] = useState(initialFolderId ?? folders[0]?.id ?? "");
  const [items, setItems] = useState<Item[]>([]);
  const [running, setRunning] = useState(false);
  const [skipped, setSkipped] = useState(0);
  const [dragOver, setDragOver] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const addFiles = (files: File[]) => {
    const media = files.filter(isMedia);
    setSkipped((n) => n + files.length - media.length);
    setItems((prev) => [
      ...prev,
      ...media.map((file) => ({
        key: `${file.name}-${file.size}-${file.lastModified}-${Math.random()}`,
        file,
        progress: 0,
        status: "waiting" as const,
      })),
    ]);
  };

  useEffect(() => {
    if (initialFiles.length) addFiles(initialFiles);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const update = (key: string, patch: Partial<Item>) =>
    setItems((prev) => prev.map((it) => (it.key === key ? { ...it, ...patch } : it)));

  const start = async () => {
    if (!folderId) return;
    setRunning(true);
    const queue = items.filter((it) => it.status === "waiting" || it.status === "error");
    let i = 0;
    let ok = 0;
    let bad = 0;
    // 동시에 3개씩 올린다
    const worker = async () => {
      while (i < queue.length) {
        const it = queue[i++];
        update(it.key, { status: "uploading", progress: 0, error: undefined });
        try {
          await uploadOne(it, folderId, (p) => update(it.key, { progress: p }));
          update(it.key, { status: "done", progress: 1 });
          ok++;
        } catch (e) {
          update(it.key, { status: "error", error: (e as Error).message });
          bad++;
        }
      }
    };
    await Promise.all([worker(), worker(), worker()]);
    setRunning(false);
    onUploaded(ok);
    // 전부 성공하면 창을 알아서 닫는다 (실패가 있으면 다시 올릴 수 있게 열어 둔다)
    if (bad === 0) onClose();
  };

  const total = items.length;
  const done = items.filter((it) => it.status === "done").length;
  const failed = items.filter((it) => it.status === "error").length;
  const pending = items.filter((it) => it.status === "waiting" || it.status === "error").length;
  const totalBytes = items.reduce((n, it) => n + it.file.size, 0);

  return (
    <div className="dialog-backdrop" onClick={(e) => e.target === e.currentTarget && !running && onClose()}>
      <div className="dialog upload-dialog">
        <h2>사진·동영상 올리기</h2>
        {folders.length === 0 ? (
          <p>먼저 <b>폴더</b> 탭에서 폴더를 하나 만들어 주세요.</p>
        ) : (
          <>
            <label className="field">
              올릴 폴더
              <select value={folderId} onChange={(e) => setFolderId(e.target.value)} disabled={running}>
                {folders.map((f) => <option key={f.id} value={f.id}>{f.name}</option>)}
              </select>
            </label>

            <div
              className={`dropzone ${dragOver ? "over" : ""}`}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                setDragOver(false);
                addFiles([...e.dataTransfer.files]);
              }}
              onClick={() => inputRef.current?.click()}
            >
              <p>여기로 파일을 끌어다 놓거나 <u>눌러서 선택</u>하세요</p>
              <small>JPG · PNG · HEIC(아이폰) · RAW · GIF · 동영상 등 · 여러 개 가능 · 용량 제한 없음</small>
              <input
                ref={inputRef}
                type="file"
                multiple
                accept={ACCEPT}
                hidden
                onChange={(e) => {
                  addFiles([...(e.target.files ?? [])]);
                  e.target.value = "";
                }}
              />
            </div>

            {skipped > 0 && <p className="muted">사진·동영상이 아닌 파일 {skipped}개는 제외했습니다.</p>}

            {total > 0 && (
              <>
                <p className="muted">
                  {total}개 · {formatBytes(totalBytes)} {done > 0 && `· 완료 ${done}`} {failed > 0 && `· 실패 ${failed}`}
                </p>
                <ul className="upload-list">
                  {items.map((it) => (
                    <li key={it.key} className={it.status}>
                      <span className="name">{it.file.name}</span>
                      <span className="state">
                        {it.status === "waiting" && "대기"}
                        {it.status === "uploading" && `${Math.round(it.progress * 100)}%`}
                        {it.status === "done" && "✓"}
                        {it.status === "error" && (it.error ?? "실패")}
                      </span>
                      <span className="bar" style={{ width: `${it.progress * 100}%` }} />
                    </li>
                  ))}
                </ul>
              </>
            )}
          </>
        )}

        <div className="row end">
          <button className="ghost" onClick={onClose} disabled={running}>
            {done > 0 && pending === 0 ? "닫기" : "취소"}
          </button>
          {folders.length > 0 && (
            <button onClick={start} disabled={running || pending === 0 || !folderId}>
              {running ? "올리는 중…" : failed > 0 ? "실패한 것 다시 올리기" : `${pending}개 올리기`}
            </button>
          )}
        </div>
        {done > 0 && !running && (
          <p className="hint">올린 직후에는 드라이브가 미리보기를 만드는 데 몇 초~몇 분 걸릴 수 있어요. 안 보이면 새로고침(⟳)을 눌러 주세요.</p>
        )}
      </div>
    </div>
  );
}
