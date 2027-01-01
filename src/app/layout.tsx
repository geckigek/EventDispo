import type { Metadata } from "next";
import { Inter } from "next/font/google";
import "./globals.css";
import { AppShell } from "@/components/AppShell";
import { ThemeProvider } from "@/components/ThemeProvider";
import { getSiteBranding } from "@/lib/branding";

// Branding kommt zur Laufzeit aus der Datenbank; beim Build (z. B. im Docker-Image) gibt es keine.
export const dynamic = "force-dynamic";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

export async function generateMetadata(): Promise<Metadata> {
  const b = await getSiteBranding();
  return {
    title: "EventDispo · Vereinsdisposition",
    description: "Personaldisposition und Schichtplanung für Vereinsveranstaltungen",
    icons: b.faviconPath ? { icon: b.faviconPath } : undefined,
  };
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="de" suppressHydrationWarning>
      <body className={`${inter.variable} min-h-screen antialiased transition-colors duration-200`}>
        <ThemeProvider>
          <AppShell>{children}</AppShell>
        </ThemeProvider>
      </body>
    </html>
  );
}
