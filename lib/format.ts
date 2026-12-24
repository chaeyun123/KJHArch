import type { Photo } from "./types";

// 날짜는 모두 한국 시간 기준으로 다룬다.
// 촬영일(EXIF)은 시간대 정보가 없는 "그 자리의 시각"이라, 업로드 시각도 한국 시각으로 바꿔서 같은 기준으로 비교한다.

const KST_OFFSET = 9 * 60 * 60 * 1000;

/** 업로드 시각(UTC ISO)을 한국 시각 "YYYY-MM-DDTHH:mm:ss" 로 */
export function toKstLocal(iso: string) {
  return new Date(Date.parse(iso) + KST_OFFSET).toISOString().slice(0, 19);
}

/** 정렬·캘린더에 쓸 대표 날짜: 촬영일, 없으면 업로드일 */
export function displayTime(p: Photo) {
  return p.takenTime ?? toKstLocal(p.createdTime);
}

export function dayKey(p: Photo) {
  return displayTime(p).slice(0, 10);
}

export type SortKey = "taken-desc" | "taken-asc" | "uploaded-desc" | "uploaded-asc";

export const SORT_LABELS: Record<SortKey, string> = {
  "taken-desc": "촬영일 최신순",
  "taken-asc": "촬영일 오래된순",
  "uploaded-desc": "업로드일 최신순",
  "uploaded-asc": "업로드일 오래된순",
};

export function sortPhotos(photos: Photo[], sort: SortKey) {
  const key = (p: Photo) =>
    sort.startsWith("taken") ? displayTime(p) : p.createdTime;
  const dir = sort.endsWith("desc") ? -1 : 1;
  return [...photos].sort((a, b) => {
    const ka = key(a);
    const kb = key(b);
    if (ka !== kb) return ka < kb ? -dir : dir;
    return a.name.localeCompare(b.name) * dir;
  });
}

const WEEKDAYS = ["일", "월", "화", "수", "목", "금", "토"];

/** "2024-05-01T13:22:10" → "2024년 5월 1일 (수) 오후 1:22" */
export function formatLocal(local: string, withTime = true) {
  const [d, t = "00:00:00"] = local.split("T");
  const [y, m, day] = d.split("-").map(Number);
  const wd = WEEKDAYS[new Date(Date.UTC(y, m - 1, day)).getUTCDay()];
  let s = `${y}년 ${m}월 ${day}일 (${wd})`;
  if (withTime) {
    const [hh, mm] = t.split(":").map(Number);
    const ampm = hh < 12 ? "오전" : "오후";
    const h12 = hh % 12 === 0 ? 12 : hh % 12;
    s += ` ${ampm} ${h12}:${String(mm).padStart(2, "0")}`;
  }
  return s;
}

export function formatUtc(iso: string) {
  return formatLocal(toKstLocal(iso));
}

export function formatBytes(n: number | null) {
  if (n == null) return "-";
  const units = ["B", "KB", "MB", "GB"];
  let i = 0;
  let v = n;
  while (v >= 1024 && i < units.length - 1) {
    v /= 1024;
    i++;
  }
  return `${v.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

export function formatDuration(ms: number | null) {
  if (!ms) return null;
  const s = Math.round(ms / 1000);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = String(s % 60).padStart(2, "0");
  return h ? `${h}:${String(m).padStart(2, "0")}:${sec}` : `${m}:${sec}`;
}

export function formatExposure(sec: number | null) {
  if (!sec) return null;
  return sec >= 1 ? `${sec}초` : `1/${Math.round(1 / sec)}초`;
}

/** 브라우저가 원본을 그대로 보여줄 수 있는 형식인지 (아니면 드라이브가 만든 JPEG 로 보여준다) */
export function browserCanShow(mime: string) {
  return ["image/jpeg", "image/png", "image/gif", "image/webp", "image/avif", "image/svg+xml"].includes(mime);
}

export function mediaUrl(id: string, size = 400) {
  return `/api/media/${id}?s=${size}`;
}

export function originalUrl(id: string, inline = false) {
  return `/api/download/${id}${inline ? "?inline=1" : ""}`;
}
