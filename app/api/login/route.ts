import { NextResponse } from "next/server";
import { createSession, NAME_COOKIE, roleForPassword, SESSION_COOKIE, SESSION_MAX_AGE } from "@/lib/auth";

export async function POST(request: Request) {
  const { password, name } = (await request.json().catch(() => ({}))) as { password?: string; name?: string };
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
    maxAge: SESSION_MAX_AGE,
  });
  const cleanName = typeof name === "string" ? name.trim().slice(0, 20) : "";
  if (cleanName) {
    res.cookies.set(NAME_COOKIE, encodeURIComponent(cleanName), {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      maxAge: SESSION_MAX_AGE,
    });
  } else {
    res.cookies.delete(NAME_COOKIE);
  }
  return res;
}
