import { Suspense } from "react";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import PublicSchichtplanClient from "./PublicSchichtplanClient";

export async function generateMetadata({ params }: { params: { token: string } }) {
  const ev = await prisma.event.findFirst({
    where: { scheduleShareToken: params.token, schedulePublishedAt: { not: null } },
    select: { name: true },
  });
  return { title: ev ? `Schichtplan · ${ev.name} · EventDispo` : "Schichtplan · EventDispo" };
}

export default async function PublicSchichtplanPage({ params }: { params: { token: string } }) {
  const ok = await prisma.event.findFirst({
    where: { scheduleShareToken: params.token, schedulePublishedAt: { not: null } },
    select: { id: true },
  });
  if (!ok) notFound();

  return (
    <Suspense fallback={<p className="text-sm text-slate-600 dark:text-slate-400">Laden…</p>}>
      <PublicSchichtplanClient token={params.token} />
    </Suspense>
  );
}
