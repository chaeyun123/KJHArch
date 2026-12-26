import { NextResponse } from "next/server";
import { createSession, NAME_COOKIE, roleForPassword, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/auth";

export async function POST(request: Request) {
  const { password } = (await request.json().catch(() => ({}))) as { password?: string };
  const role = password ? await roleForPassword(password) : null;
  if (!role) {
    // 무차별 대입을 늦추기 위해 실패하면 잠깐 기다린다
    await new Promise((r) => setTimeout(r, 800));
    return NextResponse.json({ error: "비밀번호가 맞지 않습니다." }, { status: 401 });
  }
  const res = NextResponse.json({ role });
  res.cookies.set(SESSION_COOKIE, await createSession(role), {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    path: "/",
    // 관리자만 기간을 정해 두고, 방문자는 기간 없는 쿠키 → 브라우저를 닫으면 사라진다
    ...(role === "admin" ? { maxAge: SESSION_MAX_AGE } : {}),
  });
  // 예전에 이름을 받던 쿠키가 남아 있으면 지운다
  res.cookies.delete(NAME_COOKIE);
  return res;
}
