import { readFile } from "fs/promises";
import path from "path";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const TYPES: Record<string, string> = {
  png: "image/png",
  jpg: "image/jpeg",
  webp: "image/webp",
  svg: "image/svg+xml",
  ico: "image/x-icon",
};

/**
 * `next start` liefert aus public/ nur Dateien aus, die beim Start schon vorhanden waren.
 * Diese Route liefert danach hochgeladene Logos ohne Neustart aus.
 */
export async function GET(_req: Request, props: { params: Promise<{ file: string }> }) {
  const params = await props.params;
  const match = /^[0-9a-f]{24}\.(png|jpg|webp|svg|ico)$/.exec(params.file);
  if (!match) return new Response(null, { status: 404 });

  const file = path.join(process.cwd(), "public", "uploads", "branding", params.file);
  const data = await readFile(file).catch(() => null);
  if (!data) return new Response(null, { status: 404 });

  return new Response(new Uint8Array(data), {
    headers: {
      "Content-Type": TYPES[match[1]],
      "Cache-Control": "public, max-age=3600",
      "X-Content-Type-Options": "nosniff",
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'; sandbox",
    },
  });
}
