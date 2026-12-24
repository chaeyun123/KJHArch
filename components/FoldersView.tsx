"use client";

import type { Folder, Photo } from "@/lib/types";
import { sortPhotos } from "@/lib/format";
import { Thumb } from "./PhotoGrid";
import { EmptyState } from "./BaseballIcons";

export default function FoldersView({
  folders,
  photos,
  isAdmin,
  onOpenFolder,
  onCreate,
}: {
  folders: Folder[];
  photos: Photo[];
  isAdmin: boolean;
  onOpenFolder: (id: string) => void;
  onCreate: () => void;
}) {
  const sorted = sortPhotos(photos, "taken-desc");
  return (
    <div className="folders">
      {isAdmin && (
        <button className="folder-card new" onClick={onCreate}>
          <div className="folder-cover">＋</div>
          <div className="folder-meta"><b>새 폴더</b></div>
        </button>
      )}
      {folders.map((f) => {
        const inside = sorted.filter((p) => p.folderId === f.id);
        const covers = inside.slice(0, 4);
        return (
          <button key={f.id} className="folder-card" onClick={() => onOpenFolder(f.id)}>
            <div className={`folder-cover n${covers.length}`}>
              {covers.length ? covers.map((p) => <Thumb key={p.id} photo={p} size={300} />) : <span>📁</span>}
            </div>
            <div className="folder-meta">
              <b>{f.name}</b>
              <span>{inside.length}개</span>
            </div>
          </button>
        );
      })}
      {folders.length === 0 && !isAdmin && <EmptyState text="아직 폴더가 없습니다." />}
    </div>
  );
}
