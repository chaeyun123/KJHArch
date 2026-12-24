import { NextResponse } from "next/server";
import { renameFolder, trashFile } from "@/lib/drive";
import { errorResponse, requireAdmin } from "@/lib/session";

export async function PATCH(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { id } = await ctx.params;
  const { name } = (await request.json().catch(() => ({}))) as { name?: string };
  const clean = name?.trim();
  if (!clean) return NextResponse.json({ error: "폴더 이름을 입력하세요." }, { status: 400 });
  try {
    await renameFolder(id, clean.slice(0, 200));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return errorResponse(e);
  }
}

// 폴더째 휴지통으로 (안의 사진도 함께)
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
