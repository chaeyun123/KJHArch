import "server-only";
import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { SESSION_COOKIE, verifySession, type Role } from "./auth";

export async function getRole(): Promise<Role | null> {
  const store = await cookies();
  return verifySession(store.get(SESSION_COOKIE)?.value);
}

/** 관리자가 아니면 403 응답을 돌려준다. 관리자면 null. */
export async function requireAdmin(): Promise<NextResponse | null> {
  const role = await getRole();
  if (role !== "admin") {
    return NextResponse.json({ error: "관리자만 할 수 있는 작업입니다." }, { status: 403 });
  }
  return null;
}

export async function requireViewer(): Promise<NextResponse | null> {
  const role = await getRole();
  if (!role) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  return null;
}

export function errorResponse(e: unknown) {
  const message = e instanceof Error ? e.message : String(e);
  console.error(e);
  return NextResponse.json({ error: message }, { status: 500 });
}
