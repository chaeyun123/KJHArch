import { NextResponse } from "next/server";
import { createUploadSession } from "@/lib/drive";
import { errorResponse, requireAdmin } from "@/lib/session";

// 업로드할 파일마다 구글 드라이브 업로드 주소를 발급한다.
// 파일 자체는 브라우저 → 구글로 바로 가므로 용량 제한이 없다.
export async function POST(request: Request) {
  const denied = await requireAdmin();
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as {
    name?: string;
    mimeType?: string;
    size?: number;
    folderId?: string;
  };
  if (!body.name || !body.folderId || typeof body.size !== "number") {
    return NextResponse.json({ error: "name, size, folderId 가 필요합니다." }, { status: 400 });
  }
  const origin = request.headers.get("origin") ?? new URL(request.url).origin;
  try {
    const url = await createUploadSession({
      name: body.name,
      mimeType: body.mimeType || "application/octet-stream",
      size: body.size,
      folderId: body.folderId,
      origin,
    });
    return NextResponse.json({ url });
  } catch (e) {
    return errorResponse(e);
  }
}
