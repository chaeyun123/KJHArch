import { NextResponse } from "next/server";
import { DRIVE_SCOPE } from "@/lib/drive";
import { requireAdmin } from "@/lib/session";

// 처음 한 번만: 내 구글 계정으로 드라이브 접근을 허락하고 refresh token 을 받는다
export async function GET(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const clientId = process.env.GOOGLE_CLIENT_ID;
  if (!clientId) return NextResponse.json({ error: "GOOGLE_CLIENT_ID 가 없습니다." }, { status: 500 });
  const origin = new URL(request.url).origin;
  const state = crypto.randomUUID();
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${origin}/api/oauth/callback`,
    response_type: "code",
    scope: DRIVE_SCOPE,
    access_type: "offline",
    prompt: "consent",
    state,
  }).toString();
  const res = NextResponse.redirect(url);
  res.cookies.set("oauth_state", state, { httpOnly: true, sameSite: "lax", path: "/", maxAge: 600 });
  return res;
}
