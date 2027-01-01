"use client";

import { usePathname } from "next/navigation";
import { TabNav } from "@/components/TabNav";

export function EventSubNav({
  eventId,
  canPlan,
}: {
  eventId: string;
  canPlan: boolean;
}) {
  const pathname = usePathname();
  const base = `/events/${eventId}`;

  const items: { href: string; label: string; planOnly?: boolean }[] = [
    { href: base, label: "Übersicht", planOnly: true },
    { href: `${base}/einstellungen`, label: "Einstellungen", planOnly: true },
    { href: `${base}/email-vorschlaege`, label: "E-Mail-Vorschläge", planOnly: true },
    { href: `${base}/schichtplan`, label: "Schichtplan" },
    { href: `${base}/freigabe`, label: "Freigabe & Rundmail", planOnly: true },
  ];

  const visible = items.filter((i) => !i.planOnly || canPlan);

  if (visible.length < 2) return null;

  const isActive = (href: string) => {
    if (href === base) return pathname === base;
    if (href.endsWith("/schichtplan") && pathname.startsWith(`${base}/dispo/`)) return true;
    return pathname === href || pathname.startsWith(`${href}/`);
  };

  return (
    <TabNav
      label="Event-Menü"
      items={visible.map((i) => ({ href: i.href, label: i.label, active: isActive(i.href) }))}
    />
  );
}
