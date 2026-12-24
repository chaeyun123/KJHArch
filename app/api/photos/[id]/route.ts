import { NextResponse } from "next/server";
import { trashFile, updatePhoto } from "@/lib/drive";
import { errorResponse, getRole, requireAdmin } from "@/lib/session";

// 메모·태그 수정(관리자), 좋아요(로그인한 누구나)
export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const role = await getRole();
  if (!role) return NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 });
  const body = (await request.json().catch(() => ({}))) as {
    description?: unknown;
    tags?: unknown;
    liked?: unknown;
    takenAt?: unknown;
    name?: unknown;
  };
  const patch: { description?: string; tags?: string[]; liked?: boolean; takenAt?: string | null; name?: string } = {};
  if (typeof body.liked === "boolean") patch.liked = body.liked;
  if (body.description !== undefined || body.tags !== undefined || body.takenAt !== undefined || body.name !== undefined) {
    if (role !== "admin") {
      return NextResponse.json({ error: "메모·태그·촬영일·파일 이름은 관리자만 수정할 수 있습니다." }, { status: 403 });
    }
    if (typeof body.description === "string") patch.description = body.description.slice(0, 4000);
    if (typeof body.takenAt === "string" || body.takenAt === null) patch.takenAt = body.takenAt;
    if (typeof body.name === "string") patch.name = body.name;
    if (Array.isArray(body.tags)) patch.tags = body.tags.filter((t): t is string => typeof t === "string");
  }
  try {
    return NextResponse.json(await updatePhoto(id, patch));
  } catch (e) {
    return errorResponse(e);
  }
}

// 삭제 = 드라이브 휴지통으로 이동
export async function DELETE(_request: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;
  try {
    await trashFile(id);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}
