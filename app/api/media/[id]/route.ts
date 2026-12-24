import { NextResponse } from "next/server";
import { driveFetch, forgetThumbnail, getThumbnailLink } from "@/lib/drive";
import { requireViewer } from "@/lib/session";

// 썸네일 / 크게 보기용 이미지. HEIC·RAW·동영상도 드라이브가 JPEG 로 만들어 준다.
export async function GET(request: Request, ctx: { params: Promise<{ id: string }> }) {
  const denied = await requireViewer();
  if (denied) return denied;
  const { id } = await ctx.params;
  const size = Math.min(Math.max(Number(new URL(request.url).searchParams.get("s")) || 400, 64), 2400);
  try {
    let link = await getThumbnailLink(id);
    if (!link) return new NextResponse(null, { status: 404 });
    const sized = (l: string) => l.replace(/=s\d+(-[a-z0-9-]+)?$/i, "") + `=s${size}`;
    let res = await fetch(sized(link), { cache: "no-store" });
    if (!res.ok) {
      // 썸네일 주소가 만료됐으면 새로 받아서, 인증 헤더를 붙여 다시 시도
      forgetThumbnail(id);
      link = await getThumbnailLink(id);
      if (!link) return new NextResponse(null, { status: 404 });
      res = await driveFetch(sized(link));
    }
    if (!res.ok || !res.body) return new NextResponse(null, { status: 404 });
    return new NextResponse(res.body, {
      headers: {
        "Content-Type": res.headers.get("content-type") ?? "image/jpeg",
        "Cache-Control": "private, max-age=86400",
      },
    });
  } catch {
    return new NextResponse(null, { status: 502 });
  }
}
