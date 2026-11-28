import { NextResponse } from "next/server";
import { endSession } from "@/lib/auth";

/** تسجيل الخروج: يُستدعى من نموذج في رأس الصفحة */
export async function POST(req: Request) {
  await endSession();
  return NextResponse.redirect(new URL("/", req.url), 303);
}
