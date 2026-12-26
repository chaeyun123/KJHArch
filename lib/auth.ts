// 비밀번호 로그인 세션 (쿠키). proxy 와 route handler 양쪽에서 쓰므로 Web Crypto 만 사용한다.

export type Role = "viewer" | "admin";

export const SESSION_COOKIE = "kjw_session";
/** 로그인할 때 적은 이름 (방문 기록용) */
export const NAME_COOKIE = "hwilog_name";
const SESSION_DAYS = 30;
/** 관리자: 30일 동안 로그인 유지 */
export const SESSION_MAX_AGE = SESSION_DAYS * 24 * 60 * 60;
/** 방문자: 브라우저를 닫으면 로그아웃 (쿠키 기간 없음). 브라우저가 쿠키를 되살려도 하루가 지나면 만료 */
const VIEWER_MAX_AGE = 24 * 60 * 60;

const enc = new TextEncoder();

function toHex(buf: ArrayBuffer) {
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

// 비밀번호를 서명 키에 섞어서, 비밀번호를 바꾸면 기존 세션이 모두 무효가 되게 한다.
function signingKeyFor(role: Role) {
  const secret = process.env.SESSION_SECRET ?? "";
  const pw = role === "admin" ? process.env.ADMIN_PASSWORD : process.env.SITE_PASSWORD;
  if (!secret || !pw) throw new Error("SESSION_SECRET / SITE_PASSWORD / ADMIN_PASSWORD 환경변수가 필요합니다.");
  return `${secret}:${role}:${pw}`;
}

async function hmac(key: string, data: string) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return toHex(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
}

function safeEqual(a: string, b: string) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export async function createSession(role: Role) {
  const exp = Math.floor(Date.now() / 1000) + (role === "admin" ? SESSION_MAX_AGE : VIEWER_MAX_AGE);
  const payload = `${role}.${exp}`;
  return `${payload}.${await hmac(signingKeyFor(role), payload)}`;
}

export async function verifySession(token: string | undefined | null): Promise<Role | null> {
  if (!token) return null;
  const [role, exp, sig] = token.split(".");
  if ((role !== "viewer" && role !== "admin") || !exp || !sig) return null;
  if (Number(exp) < Date.now() / 1000) return null;
  try {
    const expected = await hmac(signingKeyFor(role), `${role}.${exp}`);
    return safeEqual(expected, sig) ? role : null;
  } catch {
    return null;
  }
}

// 입력한 비밀번호가 어느 역할에 해당하는지
export async function roleForPassword(input: string): Promise<Role | null> {
  const admin = process.env.ADMIN_PASSWORD ?? "";
  const viewer = process.env.SITE_PASSWORD ?? "";
  // 길이가 달라도 비교 시간이 비슷하도록 해시끼리 비교
  const h = (s: string) => hmac("pw-compare", s);
  const inputHash = await h(input);
  if (admin && safeEqual(inputHash, await h(admin))) return "admin";
  if (viewer && safeEqual(inputHash, await h(viewer))) return "viewer";
  return null;
}
