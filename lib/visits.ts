import "server-only";
import { API, UPLOAD_API, driveFetch, driveJson, getRootFolderId } from "./drive";

// 방문 기록. 별도 DB 없이 KJWPhoto 폴더 안의 JSON 파일 하나에 저장한다.

export interface Visit {
  /** 방문 시각 (ISO, UTC) */
  t: string;
  /** 로그인할 때 적은 이름 (선택) */
  name: string | null;
  /** 예: "iPhone · 카카오톡" */
  device: string;
  /** 예: "서울, KR" (배포 환경에서만 알 수 있음) */
  place: string | null;
}

const FILE_NAME = "_HWILOG_방문기록.json";
const MARKER = "hwilogVisits";
const MAX_ENTRIES = 3000;

let fileIdCache: string | null = null;

async function findOrCreateFile() {
  if (fileIdCache) return fileIdCache;
  const params = new URLSearchParams({
    q: `appProperties has { key='${MARKER}' and value='1' } and trashed = false`,
    fields: "files(id)",
    pageSize: "1",
  });
  const found = await driveJson<{ files: { id: string }[] }>(`${API}/files?${params}`);
  if (found.files[0]) {
    fileIdCache = found.files[0].id;
    return fileIdCache;
  }
  const rootId = await getRootFolderId();
  const boundary = "hwilog" + Math.random().toString(36).slice(2);
  const meta = { name: FILE_NAME, parents: [rootId], mimeType: "application/json", appProperties: { [MARKER]: "1" } };
  const body =
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(meta)}\r\n` +
    `--${boundary}\r\nContent-Type: application/json\r\n\r\n[]\r\n--${boundary}--`;
  const created = await driveJson<{ id: string }>(`${UPLOAD_API}/files?uploadType=multipart&fields=id`, {
    method: "POST",
    headers: { "Content-Type": `multipart/related; boundary=${boundary}` },
    body,
  });
  fileIdCache = created.id;
  return fileIdCache;
}

export async function readVisits(): Promise<Visit[]> {
  const id = await findOrCreateFile();
  const res = await driveFetch(`${API}/files/${id}?alt=media`);
  if (!res.ok) throw new Error(`방문 기록을 읽지 못했습니다 (${res.status})`);
  try {
    const data = await res.json();
    return Array.isArray(data) ? data : [];
  } catch {
    return [];
  }
}

// 같은 서버 안에서 동시에 쓰면 기록이 덮어써지지 않도록 차례대로 처리
let queue: Promise<unknown> = Promise.resolve();

export function addVisit(v: Visit) {
  const job = queue.then(async () => {
    const id = await findOrCreateFile();
    const list = await readVisits();
    list.push(v);
    const trimmed = list.slice(-MAX_ENTRIES);
    const res = await driveFetch(`${UPLOAD_API}/files/${id}?uploadType=media&fields=id`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(trimmed),
    });
    if (!res.ok) throw new Error(`방문 기록을 저장하지 못했습니다 (${res.status})`);
  });
  queue = job.catch(() => {});
  return job;
}

export function describeDevice(ua: string) {
  const os = /iPhone/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua) || (/Macintosh/.test(ua) && /Mobile/.test(ua))
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Windows/.test(ua)
          ? "Windows"
          : /Mac OS X|Macintosh/.test(ua)
            ? "Mac"
            : /Linux/.test(ua)
              ? "Linux"
              : "기타";
  const browser = /KAKAOTALK/i.test(ua)
    ? "카카오톡"
    : /Instagram/.test(ua)
      ? "인스타그램"
      : /NAVER/.test(ua)
        ? "네이버앱"
        : /SamsungBrowser/.test(ua)
          ? "삼성 인터넷"
          : /Edg\//.test(ua)
            ? "Edge"
            : /Whale/.test(ua)
              ? "웨일"
              : /Firefox|FxiOS/.test(ua)
                ? "Firefox"
                : /Chrome|CriOS/.test(ua)
                  ? "Chrome"
                  : /Safari/.test(ua)
                    ? "Safari"
                    : "브라우저";
  return `${os} · ${browser}`;
}

/** Vercel 이 알려주는 대략적인 위치 (도시 단위) */
export function describePlace(headers: Headers) {
  const city = headers.get("x-vercel-ip-city");
  const country = headers.get("x-vercel-ip-country");
  if (!city && !country) return null;
  let c = city;
  try {
    c = city ? decodeURIComponent(city) : null;
  } catch {}
  return [c, country].filter(Boolean).join(", ");
}
