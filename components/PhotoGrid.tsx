"use client";

import { useMemo } from "react";
import type { Photo } from "@/lib/types";
import { displayTime, formatDuration, mediaUrl, type SortKey, toKstLocal } from "@/lib/format";

export function Thumb({ photo, size = 400 }: { photo: Photo; size?: number }) {
  if (!photo.hasThumbnail) {
    return (
      <div className="thumb-placeholder" title="드라이브가 미리보기를 만드는 중이거나, 미리보기를 지원하지 않는 형식입니다">
        <span>{photo.isVideo ? "🎬" : "🖼️"}</span>
        <small>{photo.name.split(".").pop()?.toUpperCase()}</small>
      </div>
    );
  }
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={mediaUrl(photo.id, size)} alt={photo.name} loading="lazy" decoding="async" draggable={false} />;
}

function monthLabel(local: string) {
  const [y, m] = local.slice(0, 7).split("-").map(Number);
  return `${y}년 ${m}월`;
}

export default function PhotoGrid({
  photos,
  sort,
  onOpen,
  emptyText = "사진이 없습니다.",
}: {
  photos: Photo[];
  sort: SortKey;
  onOpen: (p: Photo) => void;
  emptyText?: string;
}) {
  // 정렬 기준 날짜로 월별 묶음을 만든다
  const groups = useMemo(() => {
    const out: { label: string; items: Photo[] }[] = [];
    for (const p of photos) {
      const local = sort.startsWith("taken") ? displayTime(p) : toKstLocal(p.createdTime);
      const label = monthLabel(local);
      const last = out[out.length - 1];
      if (last && last.label === label) last.items.push(p);
      else out.push({ label, items: [p] });
    }
    return out;
  }, [photos, sort]);

  if (photos.length === 0) return <p className="empty">{emptyText}</p>;

  return (
    <div className="grid-groups">
      {groups.map((g) => (
        <section key={g.label}>
          <h3 className="group-label">
            {g.label} <span>{g.items.length}</span>
          </h3>
          <div className="photo-grid">
            {g.items.map((p) => (
              <button key={p.id} className="photo-cell" onClick={() => onOpen(p)} title={p.name}>
                <Thumb photo={p} />
                {p.isVideo && <span className="badge video">▶ {formatDuration(p.durationMs) ?? ""}</span>}
                {p.liked && <span className="badge heart">♥</span>}
              </button>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}
