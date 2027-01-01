import { prisma } from "@/lib/prisma";

export type SiteBranding = {
  menuLogoPath: string | null;
  faviconPath: string | null;
};

export async function getSiteBranding(): Promise<SiteBranding> {
  const row = await prisma.appSettings.findUnique({ where: { id: "default" } });
  return {
    menuLogoPath: row?.menuLogoPath ?? null,
    faviconPath: row?.faviconPath ?? null,
  };
}
