import "server-only";
import type { Folder, Library, Photo } from "./types";

// 구글 드라이브 REST API 를 직접 호출한다. (사이트 주인의 계정 하나만 사용)

export const API = "https://www.googleapis.com/drive/v3";
export const UPLOAD_API = "https://www.googleapis.com/upload/drive/v3";
const FOLDER_MIME = "application/vnd.google-apps.folder";
export const DRIVE_SCOPE = "https://www.googleapis.com/auth/drive";
const MAX_TAGS = 30;

function env(name: string) {
  const v = process.env[name];
  if (!v) throw new Error(`환경변수 ${name} 가 설정되지 않았습니다. README 의 준비 단계를 확인하세요.`);
  return v;
}

// ---------- 액세스 토큰 ----------

let tokenCache: { token: string; expiresAt: number } | null = null;

export async function getAccessToken() {
  if (tokenCache && tokenCache.expiresAt > Date.now() + 60_000) return tokenCache.token;
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: env("GOOGLE_CLIENT_ID"),
      client_secret: env("GOOGLE_CLIENT_SECRET"),
      refresh_token: env("GOOGLE_REFRESH_TOKEN"),
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(
      `구글 인증에 실패했습니다 (${data.error ?? res.status}). GOOGLE_REFRESH_TOKEN 을 다시 발급받아야 할 수 있습니다.`,
    );
  }
  tokenCache = { token: data.access_token, expiresAt: Date.now() + data.expires_in * 1000 };
  return tokenCache.token;
}

export async function driveFetch(url: string, init: RequestInit = {}) {
  const token = await getAccessToken();
  const headers = new Headers(init.headers);
  headers.set("Authorization", `Bearer ${token}`);
  return fetch(url, { ...init, headers, cache: "no-store" });
}

export async function driveJson<T>(url: string, init: RequestInit = {}): Promise<T> {
  const res = await driveFetch(url, init);
  if (!res.ok) {
    let msg = `${res.status}`;
    try {
      const body = await res.json();
      msg = body.error?.message ?? msg;
    } catch {}
    throw new Error(`구글 드라이브 요청 실패: ${msg}`);
  }
  if (res.status === 204) return undefined as T;
  return res.json();
}

export function q(s: string) {
  return s.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

// ---------- 최상위 폴더 (KJWPhoto) ----------

let rootIdCache: string | null = null;

export async function getRootFolderId() {
  if (process.env.DRIVE_ROOT_FOLDER_ID) return process.env.DRIVE_ROOT_FOLDER_ID;
  if (rootIdCache) return rootIdCache;
  const name = process.env.DRIVE_ROOT_FOLDER_NAME || "KJWPhoto";
  const params = new URLSearchParams({
    q: `name = '${q(name)}' and mimeType = '${FOLDER_MIME}' and 'root' in parents and trashed = false`,
    fields: "files(id)",
    pageSize: "1",
  });
  const found = await driveJson<{ files: { id: string }[] }>(`${API}/files?${params}`);
  if (found.files[0]) {
    rootIdCache = found.files[0].id;
  } else {
    // 없으면 내 드라이브 최상단에 새로 만든다
    const created = await driveJson<{ id: string }>(`${API}/files?fields=id`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ name, mimeType: FOLDER_MIME }),
    });
    rootIdCache = created.id;
  }
  return rootIdCache;
}

// ---------- 목록 ----------

const FILE_FIELDS = [
  "id",
  "name",
  "mimeType",
  "size",
  "createdTime",
  "modifiedTime",
  "description",
  "appProperties",
  "parents",
  "hasThumbnail",
  "thumbnailLink",
  // 위치(location)는 일부러 받지 않는다
  "imageMediaMetadata(width,height,rotation,time,cameraMake,cameraModel,exposureTime,aperture,focalLength,isoSpeed,flashUsed,lens)",
  "videoMediaMetadata(width,height,durationMillis)",
].join(",");

interface DriveFile {
  id: string;
  name: string;
  mimeType: string;
  size?: string;
  createdTime: string;
  modifiedTime: string;
  description?: string;
  appProperties?: Record<string, string>;
  parents?: string[];
  hasThumbnail?: boolean;
  thumbnailLink?: string;
  imageMediaMetadata?: {
    width?: number;
    height?: number;
    rotation?: number;
    time?: string;
    cameraMake?: string;
    cameraModel?: string;
    exposureTime?: number;
    aperture?: number;
    focalLength?: number;
    isoSpeed?: number;
    flashUsed?: boolean;
    lens?: string;
  };
  videoMediaMetadata?: { width?: number; height?: number; durationMillis?: string };
}

// 썸네일 주소는 몇 시간 동안 유효하므로 잠깐 기억해 둔다
const thumbLinks = new Map<string, { link: string; at: number }>();
const THUMB_TTL = 60 * 60 * 1000;

function parseExifTime(t?: string): string | null {
  // "2024:05:01 13:22:10" → "2024-05-01T13:22:10"
  if (!t) return null;
  const m = t.match(/^(\d{4})[:-](\d{2})[:-](\d{2})[ T](\d{2}):(\d{2}):(\d{2})/);
  if (!m || m[1] === "0000") return null;
  return `${m[1]}-${m[2]}-${m[3]}T${m[4]}:${m[5]}:${m[6]}`;
}

function parseManualTime(t?: string): string | null {
  if (!t || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(t)) return null;
  return t.length === 16 ? `${t}:00` : t;
}

function tagsFrom(props?: Record<string, string>) {
  if (!props) return [];
  return Object.keys(props)
    .filter((k) => /^tag\d+$/.test(k))
    .sort((a, b) => Number(a.slice(3)) - Number(b.slice(3)))
    .map((k) => props[k])
    .filter(Boolean);
}

function toPhoto(f: DriveFile, folderIds: Set<string>): Photo {
  const img = f.imageMediaMetadata;
  const vid = f.videoMediaMetadata;
  const rotated = img?.rotation === 1 || img?.rotation === 3;
  const width = img?.width ?? vid?.width ?? null;
  const height = img?.height ?? vid?.height ?? null;
  const camera = [img?.cameraMake, img?.cameraModel].filter(Boolean).join(" ").trim();
  if (f.thumbnailLink) thumbLinks.set(f.id, { link: f.thumbnailLink, at: Date.now() });
  return {
    id: f.id,
    name: f.name,
    mimeType: f.mimeType,
    isVideo: f.mimeType.startsWith("video/"),
    folderId: f.parents?.find((p) => folderIds.has(p)) ?? null,
    size: f.size ? Number(f.size) : null,
    createdTime: f.createdTime,
    modifiedTime: f.modifiedTime,
    // 사진 속 촬영일이 없으면 관리자가 직접 넣은 날짜를 쓴다
    takenTime: parseExifTime(img?.time) ?? parseManualTime(f.appProperties?.takenAt),
    takenEdited: !parseExifTime(img?.time) && Boolean(parseManualTime(f.appProperties?.takenAt)),
    width: rotated ? height : width,
    height: rotated ? width : height,
    durationMs: vid?.durationMillis ? Number(vid.durationMillis) : null,
    camera: camera || null,
    lens: img?.lens ?? null,
    exposureTime: img?.exposureTime ?? null,
    aperture: img?.aperture ?? null,
    focalLength: img?.focalLength ?? null,
    iso: img?.isoSpeed ?? null,
    flash: img?.flashUsed ?? null,
    hasThumbnail: Boolean(f.hasThumbnail && f.thumbnailLink),
    description: f.description ?? "",
    tags: tagsFrom(f.appProperties),
    liked: f.appProperties?.liked === "1",
  };
}

async function listAll(query: string, fields: string) {
  const out: DriveFile[] = [];
  let pageToken: string | undefined;
  do {
    const params = new URLSearchParams({
      q: query,
      fields: `nextPageToken,files(${fields})`,
      pageSize: "1000",
    });
    if (pageToken) params.set("pageToken", pageToken);
    const page = await driveJson<{ files: DriveFile[]; nextPageToken?: string }>(`${API}/files?${params}`);
    out.push(...page.files);
    pageToken = page.nextPageToken;
  } while (pageToken);
  return out;
}

let libraryCache: { data: Library; at: number } | null = null;
const LIBRARY_TTL = 30 * 1000;

export function invalidateLibrary() {
  libraryCache = null;
}

export async function getLibrary(force = false): Promise<Library> {
  if (!force && libraryCache && Date.now() - libraryCache.at < LIBRARY_TTL) return libraryCache.data;

  const rootId = await getRootFolderId();
  const folderFiles = await listAll(
    `'${rootId}' in parents and mimeType = '${FOLDER_MIME}' and trashed = false`,
    "id,name,createdTime",
  );
  const folders: Folder[] = folderFiles
    .map((f) => ({ id: f.id, name: f.name, createdTime: f.createdTime }))
    .sort((a, b) => a.name.localeCompare(b.name, "ko"));

  // 최상위 폴더 + 하위 폴더들 안의 사진·동영상을 모두 가져온다
  const parentIds = [rootId, ...folders.map((f) => f.id)];
  const folderIds = new Set(folders.map((f) => f.id));
  const photos: Photo[] = [];
  for (let i = 0; i < parentIds.length; i += 40) {
    const chunk = parentIds.slice(i, i + 40);
    const parents = chunk.map((id) => `'${id}' in parents`).join(" or ");
    const files = await listAll(
      `(${parents}) and trashed = false and mimeType != '${FOLDER_MIME}'`,
      FILE_FIELDS,
    );
    for (const f of files) {
      if (isMediaFile(f.name, f.mimeType)) photos.push(toPhoto(f, folderIds));
    }
  }

  const data = { rootId, folders, photos };
  libraryCache = { data, at: Date.now() };
  return data;
}

const RAW_EXT = /\.(heic|heif|dng|cr2|cr3|nef|arw|orf|rw2|raf|srw|pef|raw)$/i;

export function isMediaFile(name: string, mimeType: string) {
  return mimeType.startsWith("image/") || mimeType.startsWith("video/") || RAW_EXT.test(name);
}

// ---------- 폴더 ----------

export async function createFolder(name: string) {
  const rootId = await getRootFolderId();
  const f = await driveJson<DriveFile>(`${API}/files?fields=id,name,createdTime`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name, mimeType: FOLDER_MIME, parents: [rootId] }),
  });
  invalidateLibrary();
  return { id: f.id, name: f.name, createdTime: f.createdTime } satisfies Folder;
}

async function assertInsideRoot(fileId: string) {
  const rootId = await getRootFolderId();
  const lib = await getLibrary();
  const ok =
    lib.folders.some((f) => f.id === fileId) || lib.photos.some((p) => p.id === fileId) || fileId === rootId;
  if (ok) return;
  // 캐시가 오래됐을 수 있으니 한 번 더 확인
  const fresh = await getLibrary(true);
  if (!fresh.folders.some((f) => f.id === fileId) && !fresh.photos.some((p) => p.id === fileId)) {
    throw new Error("KJWPhoto 폴더 밖의 파일은 다룰 수 없습니다.");
  }
}

export async function renameFolder(id: string, name: string) {
  await assertInsideRoot(id);
  await driveJson(`${API}/files/${id}?fields=id`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ name }),
  });
  invalidateLibrary();
}

/** 휴지통으로 보낸다 (30일 안에 드라이브에서 복구 가능) */
export async function trashFile(id: string) {
  await assertInsideRoot(id);
  await driveJson(`${API}/files/${id}?fields=id`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ trashed: true }),
  });
  invalidateLibrary();
}

/** 사진을 다른 폴더로 옮긴다 */
export async function movePhotos(ids: string[], folderId: string) {
  const lib = await getLibrary(true);
  if (!lib.folders.some((f) => f.id === folderId)) throw new Error("옮길 폴더를 찾을 수 없습니다.");
  let moved = 0;
  for (const id of ids) {
    const photo = lib.photos.find((p) => p.id === id);
    if (!photo) throw new Error("KJWPhoto 폴더 밖의 파일은 다룰 수 없습니다.");
    const from = photo.folderId ?? lib.rootId;
    if (from === folderId) continue;
    await driveJson(`${API}/files/${id}?fields=id&addParents=${folderId}&removeParents=${from}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: "{}",
    });
    moved++;
  }
  invalidateLibrary();
  return moved;
}

// ---------- 사진 정보 수정 ----------

export async function updatePhoto(
  id: string,
  patch: { description?: string; tags?: string[]; liked?: boolean; takenAt?: string | null; name?: string },
) {
  await assertInsideRoot(id);
  const body: { description?: string; name?: string; appProperties?: Record<string, string | null> } = {};
  if (patch.description !== undefined) body.description = patch.description;
  if (patch.name !== undefined) {
    const name = patch.name.trim();
    if (!name) throw new Error("파일 이름을 입력하세요.");
    if (name.length > 200) throw new Error("파일 이름이 너무 깁니다.");
    body.name = name;
  }
  const props: Record<string, string | null> = {};
  if (patch.liked !== undefined) props.liked = patch.liked ? "1" : null;
  if (patch.takenAt !== undefined) {
    if (patch.takenAt !== null && !parseManualTime(patch.takenAt)) throw new Error("촬영일 형식이 올바르지 않습니다.");
    props.takenAt = patch.takenAt ? patch.takenAt.slice(0, 19) : null;
  }
  if (patch.tags !== undefined) {
    const tags = cleanTags(patch.tags);
    for (let i = 0; i < MAX_TAGS; i++) props[`tag${i}`] = tags[i] ?? null;
  }
  if (Object.keys(props).length) body.appProperties = props;

  const f = await driveJson<DriveFile>(`${API}/files/${id}?fields=${encodeURIComponent(FILE_FIELDS)}`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  invalidateLibrary();
  const lib = await getLibrary();
  return toPhoto(f, new Set(lib.folders.map((x) => x.id)));
}

function cleanTags(tags: string[]) {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of tags) {
    const t = raw.trim().replace(/^#/, "");
    if (!t || seen.has(t)) continue;
    // 드라이브 appProperties 는 키+값이 124바이트까지라 태그 하나를 100바이트로 제한
    if (new TextEncoder().encode(t).length > 100) throw new Error(`태그가 너무 깁니다: ${t}`);
    seen.add(t);
    out.push(t);
  }
  if (out.length > MAX_TAGS) throw new Error(`태그는 사진당 ${MAX_TAGS}개까지 달 수 있습니다.`);
  return out;
}

// ---------- 업로드 ----------

/** 브라우저가 구글에 직접 올릴 수 있는 이어올리기(resumable) 주소를 만든다 */
export async function createUploadSession(opts: {
  name: string;
  mimeType: string;
  size: number;
  folderId: string;
  origin: string;
}) {
  await assertInsideRoot(opts.folderId);
  const res = await driveFetch(`${UPLOAD_API}/files?uploadType=resumable&fields=id`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json; charset=UTF-8",
      "X-Upload-Content-Type": opts.mimeType,
      "X-Upload-Content-Length": String(opts.size),
      // 이 헤더가 있어야 브라우저에서 이 주소로 직접 PUT 할 수 있다 (CORS)
      Origin: opts.origin,
    },
    body: JSON.stringify({ name: opts.name, parents: [opts.folderId], mimeType: opts.mimeType }),
  });
  if (!res.ok) throw new Error(`업로드 준비 실패: ${res.status} ${await res.text()}`);
  const url = res.headers.get("Location");
  if (!url) throw new Error("업로드 주소를 받지 못했습니다.");
  invalidateLibrary();
  return url;
}

// ---------- 썸네일 / 원본 ----------

export async function getThumbnailLink(id: string) {
  const cached = thumbLinks.get(id);
  if (cached && Date.now() - cached.at < THUMB_TTL) return cached.link;
  await assertInsideRoot(id);
  const f = await driveJson<DriveFile>(`${API}/files/${id}?fields=thumbnailLink`);
  if (!f.thumbnailLink) return null;
  thumbLinks.set(id, { link: f.thumbnailLink, at: Date.now() });
  return f.thumbnailLink;
}

export function forgetThumbnail(id: string) {
  thumbLinks.delete(id);
}

export async function fetchOriginal(id: string, range?: string | null) {
  await assertInsideRoot(id);
  const headers: Record<string, string> = {};
  if (range) headers.Range = range;
  return driveFetch(`${API}/files/${id}?alt=media`, { headers });
}

export async function getFileMeta(id: string) {
  return driveJson<{ name: string; mimeType: string; size?: string }>(
    `${API}/files/${id}?fields=name,mimeType,size`,
  );
}
