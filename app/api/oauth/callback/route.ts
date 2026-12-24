import { cookies } from "next/headers";
import { requireAdmin } from "@/lib/session";

function page(body: string) {
  return new Response(
    `<!doctype html><meta charset="utf-8"><title>구글 연결</title>
<body style="font-family:system-ui;max-width:720px;margin:40px auto;padding:0 16px;line-height:1.6">${body}</body>`,
    { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } },
  );
}

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export async function GET(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const url = new URL(request.url);
  const store = await cookies();
  const expected = store.get("oauth_state")?.value;
  store.delete("oauth_state");
  if (url.searchParams.get("error")) return page(`<h2>연결이 취소되었습니다</h2><p>${esc(url.searchParams.get("error")!)}</p>`);
  if (!expected || expected !== url.searchParams.get("state")) return page("<h2>잘못된 요청입니다. 다시 시도하세요.</h2>");

  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code: url.searchParams.get("code") ?? "",
      client_id: process.env.GOOGLE_CLIENT_ID ?? "",
      client_secret: process.env.GOOGLE_CLIENT_SECRET ?? "",
      redirect_uri: `${url.origin}/api/oauth/callback`,
      grant_type: "authorization_code",
    }),
  });
  const data = await res.json();
  if (!res.ok || !data.refresh_token) {
    return page(`<h2>토큰을 받지 못했습니다</h2><pre>${esc(JSON.stringify(data, null, 2))}</pre>`);
  }
  return page(`<h2>구글 드라이브 연결 성공 ✅</h2>
<p>아래 값을 <code>.env.local</code> 의 <code>GOOGLE_REFRESH_TOKEN=</code> 뒤에 붙여넣고 서버를 다시 시작하세요.
배포할 때는 Vercel 환경변수에도 같은 값을 넣습니다.</p>
<p><b>이 값은 비밀번호처럼 다루세요. 다른 사람에게 보여주면 안 됩니다.</b></p>
<textarea readonly rows="4" style="width:100%;font-family:monospace" onclick="this.select()">${esc(data.refresh_token)}</textarea>`);
}
