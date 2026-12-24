import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { addVisit, describeDevice, describePlace, readVisits } from "@/lib/visits";
import { errorResponse, getRole, requireAdmin } from "@/lib/session";
import { NAME_COOKIE } from "@/lib/auth";

// 방문 기록 남기기 (관리자 본인 방문은 기록하지 않음)
export async function POST(request: Request) {
  const role = await getRole();
  if (!role) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  if (role === "admin") return NextResponse.json({ ok: true, skipped: true });
  const store = await cookies();
  let name: string | null = null;
  try {
    name = decodeURIComponent(store.get(NAME_COOKIE)?.value ?? "") || null;
  } catch {}
  try {
    await addVisit({
      t: new Date().toISOString(),
      name,
      device: describeDevice(request.headers.get("user-agent") ?? ""),
      place: describePlace(request.headers),
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

// 방문 기록 보기 (관리자만)
export async function GET() {
  const denied = await requireAdmin();
  if (denied) return denied;
  try {
    const list = await readVisits();
    return NextResponse.json({ visits: list.reverse() });
  } catch (e) {
    return errorResponse(e);
  }
}
