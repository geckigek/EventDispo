import { redirect } from "next/navigation";
import { getAppSession } from "@/lib/api-session";
import { isAdminOrPlanner } from "@/lib/event-access";
import { checkAuthorize, loadMcpSettings } from "@/lib/mcp-access";
import { prisma } from "@/lib/prisma";
import { ConsentForm } from "./ConsentForm";

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

function Message({ title, text }: { title: string; text: string }) {
  return (
    <div className="mx-auto max-w-md">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
      <p className="mt-3 text-slate-700">{text}</p>
    </div>
  );
}

/** Hier landet, wer in ChatGPT, Claude oder einem anderen Programm auf „Verbinden“ klickt. */
export default async function AuthorizePage({ searchParams }: Props) {
  const params = Object.fromEntries(
    Object.entries(await searchParams).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : [])),
  );
  const settings = await loadMcpSettings();
  if (!settings.enabled) {
    return <Message title="KI-Anbindung ausgeschaltet" text="Ein Administrator kann sie unter Administration, KI-Anbindung einschalten." />;
  }
  const { user } = await getAppSession();
  if (!user) redirect(`/login?weiter=${encodeURIComponent(`/oauth/authorize?${new URLSearchParams(params)}`)}`);
  if (!isAdminOrPlanner(user)) {
    return <Message title="Nicht möglich" text="KI-Programme verbinden können nur Konten, die Veranstaltungen planen." />;
  }
  const request = await checkAuthorize(params);
  if ("error" in request) return <Message title="Verbindung nicht möglich" text={request.error} />;
  const account = await prisma.user.findUniqueOrThrow({ where: { id: user.userId }, select: { name: true, email: true } });
  return (
    <ConsentForm
      request={params}
      settings={settings}
      clientName={request.clientName}
      target={new URL(request.redirectUri).host}
      account={`${account.name} (${account.email})`}
    />
  );
}
