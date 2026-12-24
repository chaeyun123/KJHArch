import { NextResponse } from "next/server";
import { fetchOriginal, getFileMeta } from "@/lib/drive";
import { errorResponse, requireViewer } from "@/lib/session";

// 원본 파일. ?inline=1 이면 브라우저에서 바로 재생/표시 (동영상 재생용, Range 지원)
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireViewer();
  if (denied) return denied;
  const { id } = await ctx.params;
  const inline = new URL(request.url).searchParams.has("inline");
  try {
    const meta = await getFileMeta(id);
    const upstream = await fetchOriginal(id, request.headers.get("range"));
    if (!upstream.ok && upstream.status !== 206) {
      return NextResponse.json({ error: "파일을 가져오지 못했습니다." }, { status: upstream.status });
    }
    const headers = new Headers();
    headers.set("Content-Type", meta.mimeType || "application/octet-stream");
    for (const h of ["content-length", "content-range", "accept-ranges"]) {
      const v = upstream.headers.get(h);
      if (v) headers.set(h, v);
    }
    if (!headers.has("accept-ranges")) headers.set("Accept-Ranges", "bytes");
    headers.set(
      "Content-Disposition",
      `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(meta.name)}`,
    );
    headers.set("Cache-Control", "private, max-age=3600");
    return new NextResponse(upstream.body, { status: upstream.status, headers });
  } catch (e) {
    return errorResponse(e);
  }
}
