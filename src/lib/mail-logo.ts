import path from "path";
import sharp from "sharp";
import { getSiteBranding } from "@/lib/branding";

/** Anzeigehöhe in der E-Mail; die Datei ist für scharfe Bildschirme doppelt so groß. */
const LOGO_HEIGHT = 96;
const LOGO_MAX_WIDTH = 220;

export type MailColors = {
  /** Farbstreifen, wie im Logo */
  primary: string;
  secondary: string;
  /** primary, bei Bedarf abgedunkelt: lesbar als Schrift auf Weiß und als Fläche unter weißer Schrift */
  accent: string;
};
export type MailLogo = { png: Buffer; width: number; height: number; colors: MailColors };

type Rgb = [number, number, number];

const DEFAULT_COLORS: MailColors = { primary: "#0b5cff", secondary: "#f9d71c", accent: "#0b5cff" };
const GREY_LOGO_COLORS: MailColors = { primary: "#1c1b19", secondary: "#a8a29a", accent: "#1c1b19" };

const hex = (c: Rgb) => `#${c.map((v) => Math.round(v).toString(16).padStart(2, "0")).join("")}`;
const distance = (a: Rgb, b: Rgb) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

/** Kontrast zu Weiß nach WCAG */
function contrastToWhite(c: Rgb): number {
  const [r, g, b] = c.map((v) => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4));
  return 1.05 / (0.2126 * r + 0.7152 * g + 0.0722 * b + 0.05);
}

/** Die zwei häufigsten deutlich verschiedenen Farben. Weiß, Schwarz, Grau und Durchsichtiges zählen nicht. */
export async function colorsFromImage(image: Buffer): Promise<MailColors> {
  const { data } = await sharp(image)
    .resize(96, 96, { fit: "inside" })
    .ensureAlpha()
    .toColourspace("srgb")
    .raw()
    .toBuffer({ resolveWithObject: true });

  const bins = new Map<number, { sum: Rgb; count: number }>();
  let total = 0;
  for (let i = 0; i < data.length; i += 4) {
    const c: Rgb = [data[i], data[i + 1], data[i + 2]];
    if (data[i + 3] < 200 || Math.max(...c) - Math.min(...c) < 48) continue;
    const key = ((c[0] >> 5) << 6) | ((c[1] >> 5) << 3) | (c[2] >> 5);
    const bin = bins.get(key) ?? { sum: [0, 0, 0], count: 0 };
    bin.sum = [bin.sum[0] + c[0], bin.sum[1] + c[1], bin.sum[2] + c[2]];
    bin.count++;
    bins.set(key, bin);
    total++;
  }
  if (total === 0) return GREY_LOGO_COLORS;

  // Ähnliche Töne zusammenzählen, damit Verläufe und Kantenglättung nicht die Rangfolge verfälschen.
  const groups: { color: Rgb; count: number }[] = [];
  for (const { sum, count } of Array.from(bins.values()).sort((a, b) => b.count - a.count)) {
    const color: Rgb = [sum[0] / count, sum[1] / count, sum[2] / count];
    const near = groups.find((g) => distance(g.color, color) < 80);
    if (near) near.count += count;
    else groups.push({ color, count });
  }
  groups.sort((a, b) => b.count - a.count);

  const primary = groups[0].color;
  const second = groups.find((g) => distance(g.color, primary) > 110 && g.count >= total * 0.04);
  let accent = primary;
  while (contrastToWhite(accent) < 4.5) accent = accent.map((v) => v * 0.95) as Rgb;
  return {
    primary: hex(primary),
    secondary: hex(second?.color ?? (primary.map((v) => v + (255 - v) * 0.6) as Rgb)),
    accent: hex(accent),
  };
}

/** Hochgeladenes Logo als PNG samt Farben. Ohne lesbares Logo gelten die Farben der Anwendung. */
export async function loadMailLogo(): Promise<MailLogo | { png: null; colors: MailColors }> {
  const none = { png: null, colors: DEFAULT_COLORS };
  const { menuLogoPath } = await getSiteBranding();
  if (!menuLogoPath?.startsWith("/")) return none;
  const publicDir = path.join(process.cwd(), "public");
  const file = path.join(publicDir, menuLogoPath);
  if (!file.startsWith(publicDir + path.sep)) return none;
  try {
    const { data, info } = await sharp(file)
      .resize(LOGO_MAX_WIDTH * 2, LOGO_HEIGHT * 2, { fit: "inside" })
      .png()
      .toBuffer({ resolveWithObject: true });
    return {
      png: data,
      width: Math.round(info.width / 2),
      height: Math.round(info.height / 2),
      colors: await colorsFromImage(data),
    };
  } catch (e) {
    console.error("[infomail] Logo nicht lesbar:", e);
    return none;
  }
}
