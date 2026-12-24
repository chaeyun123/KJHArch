import { NextResponse } from "next/server";
import { movePhotos } from "@/lib/drive";
import { errorResponse, requireAdmin } from "@/lib/session";

// 사진 여러 장을 다른 폴더로 옮긴다
export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const { ids, folderId } = (await request.json().catch(() => ({}))) as { ids?: unknown; folderId?: unknown };
  if (!Array.isArray(ids) || !ids.length || typeof folderId !== "string") {
    return NextResponse.json({ error: "ids 와 folderId 가 필요합니다." }, { status: 400 });
  }
  try {
    const moved = await movePhotos(ids.filter((x): x is string => typeof x === "string").slice(0, 500), folderId);
    return NextResponse.json({ moved });
  } catch (e) {
    return errorResponse(e);
  }
}
