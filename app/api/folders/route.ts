import { NextResponse } from "next/server";
import { createFolder } from "@/lib/drive";
import { errorResponse, requireAdmin } from "@/lib/session";

export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { name } = (await request.json().catch(() => ({}))) as { name?: string };
  const clean = name?.trim();
  if (!clean) return NextResponse.json({ error: "폴더 이름을 입력하세요." }, { status: 400 });
  try {
    return NextResponse.json(await createFolder(clean.slice(0, 200)));
  } catch (e) {
    return errorResponse(e);
  }
}
