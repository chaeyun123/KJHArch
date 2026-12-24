import { NextResponse } from "next/server";
import { getLibrary } from "@/lib/drive";
import { errorResponse, requireViewer } from "@/lib/session";

// 폴더 목록 + 모든 사진·동영상
export async function GET(request: Request) {
  const denied = await requireViewer();
  if (denied) return denied;
  try {
    const force = new URL(request.url).searchParams.has("refresh");
    return NextResponse.json(await getLibrary(force));
  } catch (e) {
    return errorResponse(e);
  }
}
