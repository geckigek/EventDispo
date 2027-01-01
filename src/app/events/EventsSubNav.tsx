"use client";

import { usePathname } from "next/navigation";
import { TabNav } from "@/components/TabNav";

/** Nur auf den Listenseiten; Events haben ein eigenes Menü. */
export function EventsSubNav({ canCreate }: { canCreate: boolean }) {
  const pathname = usePathname();
  if (!["/events", "/events/vergangen", "/events/vorlagen", "/events/stationen"].includes(pathname)) return null;

  return (
    <TabNav
      label="Veranstaltungen Untermenü"
      items={[
        { href: "/events", label: "Aktuell", active: pathname === "/events" },
        { href: "/events/vergangen", label: "Vergangen", active: pathname === "/events/vergangen" },
        ...(canCreate
          ? [
              { href: "/events/vorlagen", label: "Vorlagen", active: pathname === "/events/vorlagen" },
              { href: "/events/stationen", label: "Stationen", active: pathname === "/events/stationen" },
            ]
          : []),
      ]}
    />
  );
}
