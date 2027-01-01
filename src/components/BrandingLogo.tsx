"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

export function BrandingLogo({ href }: { href: string }) {
  const [logoPath, setLogoPath] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      const r = await fetch("/api/site/branding");
      const data = await r.json().catch(() => ({}));
      if (!cancelled && typeof data.menuLogoPath === "string" && data.menuLogoPath.trim()) {
        setLogoPath(data.menuLogoPath.trim());
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (logoPath) {
    return (
      <Link href={href} className="flex items-center">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={logoPath} alt="Logo" className="h-9 w-auto max-h-9 max-w-[140px] object-contain" />
      </Link>
    );
  }

  return (
    <Link href={href} className="flex items-center gap-2.5 font-semibold tracking-tight">
      <span
        className="flex h-8 w-8 items-center justify-center bg-brand-yellow text-xs font-bold text-brand-ink"
        aria-hidden
      >
        MV
      </span>
      <span>EventDispo</span>
    </Link>
  );
}
