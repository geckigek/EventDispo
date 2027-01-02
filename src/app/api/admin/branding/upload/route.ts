import { mkdir, writeFile } from "fs/promises";
import path from "path";
import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { logActivity } from "@/lib/activity-log";
import { prisma } from "@/lib/prisma";
import { getAdminUserId } from "@/lib/admin-session";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const MAX_BYTES = 2 * 1024 * 1024;

const ALLOWED: Record<string, string[]> = {
  favicon: ["image/png", "image/x-icon", "image/vnd.microsoft.icon", "image/svg+xml", "image/jpeg"],
  logo: ["image/png", "image/svg+xml", "image/jpeg", "image/webp"],
};

export async function POST(req: Request) {
  const adminId = await getAdminUserId();
  if (!adminId) {
    return NextResponse.json({ error: "Nur für Administratoren." }, { status: 403 });
  }

  const form = await req.formData().catch(() => null);
  if (!form) {
    return NextResponse.json({ error: "Formular fehlt" }, { status: 400 });
  }

  const kind = String(form.get("kind") ?? "");
  if (kind !== "favicon" && kind !== "logo") {
    return NextResponse.json({ error: "kind muss favicon oder logo sein" }, { status: 400 });
  }

  const file = form.get("file");
  if (!file || !(file instanceof Blob)) {
    return NextResponse.json({ error: "Datei fehlt" }, { status: 400 });
  }

  if (file.size > MAX_BYTES) {
    return NextResponse.json({ error: "Datei zu groß (max. 2 MB)" }, { status: 400 });
  }

  const mime = file.type || "application/octet-stream";
  if (!ALLOWED[kind].includes(mime)) {
    return NextResponse.json({ error: `Dateityp nicht erlaubt (${mime})` }, { status: 400 });
  }

  const ext =
    mime === "image/svg+xml"
      ? "svg"
      : mime === "image/png"
        ? "png"
        : mime === "image/jpeg"
          ? "jpg"
          : mime === "image/webp"
            ? "webp"
            : kind === "favicon"
              ? "ico"
              : "png";

  const name = `${randomBytes(12).toString("hex")}.${ext}`;
  const dir = path.join(process.cwd(), "public", "uploads", "branding");
  await mkdir(dir, { recursive: true });
  const buf = Buffer.from(await file.arrayBuffer());
  await writeFile(path.join(dir, name), buf);

  const publicPath = `/uploads/branding/${name}`;

  await prisma.appSettings.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      ...(kind === "favicon" ? { faviconPath: publicPath } : { menuLogoPath: publicPath }),
    },
    update: kind === "favicon" ? { faviconPath: publicPath } : { menuLogoPath: publicPath },
  });

  await logActivity({ action: "admin.settings", details: kind === "logo" ? "Logo hochgeladen" : "Favicon hochgeladen" });
  return NextResponse.json({ ok: true, path: publicPath, kind });
}
