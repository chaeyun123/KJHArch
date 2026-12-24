import { NextResponse } from "next/server";
import { getRole } from "@/lib/session";

export async function GET() {
  return NextResponse.json({ role: await getRole() });
}
