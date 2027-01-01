import { NextResponse } from "next/server";
import { z } from "zod";
import { resetPasswordWithToken } from "@/lib/password-reset";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const bodySchema = z.object({ token: z.string().min(1).max(200), password: z.string().min(8).max(200) });

export async function POST(req: Request) {
  const parsed = bodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Das Passwort muss mindestens 8 Zeichen haben." }, { status: 400 });
  }
  if (!(await resetPasswordWithToken(parsed.data.token, parsed.data.password))) {
    return NextResponse.json({ error: "Der Link ist abgelaufen oder wurde schon verwendet.", expired: true }, { status: 410 });
  }
  return NextResponse.json({ ok: true });
}
