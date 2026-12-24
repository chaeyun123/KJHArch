import { NextResponse, type NextRequest } from "next/server";
import { SESSION_COOKIE, verifySession } from "@/lib/auth";

// 비밀번호로 로그인하지 않은 사람은 로그인 화면으로 보낸다
export async function proxy(request: NextRequest) {
  const role = await verifySession(request.cookies.get(SESSION_COOKIE)?.value);
  if (role) return NextResponse.next();

  const { pathname, search } = request.nextUrl;
  if (pathname.startsWith("/api/")) {
    return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  }
  const url = request.nextUrl.clone();
  url.pathname = "/login";
  url.search = "";
  if (pathname !== "/") url.searchParams.set("next", pathname + search);
  else if (search) url.searchParams.set("next", "/" + search);
  return NextResponse.redirect(url);
}

export const config = {
  // 로그인 화면, 로그인 API, 정적 파일은 제외
  matcher: ["/((?!login|privacy|api/login|_next/static|_next/image|favicon.ico|icon.png|logo.png).*)"],
};
