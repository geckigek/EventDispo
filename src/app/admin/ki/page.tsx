import { format } from "date-fns";
import { de } from "date-fns/locale";
import Link from "next/link";
import { AiAccessList } from "@/components/AiAccessList";
import { mutedText } from "@/components/structure/styles";
import { listAccesses, loadMcpSettings, mcpUrl } from "@/lib/mcp-access";
import { isToolAvailable, MCP_TOOLS, type McpToolName } from "@/lib/mcp-tools";
import { prisma } from "@/lib/prisma";
import { McpSwitch } from "./McpSwitch";

const h2 = "text-lg font-semibold text-slate-900 dark:text-slate-100";

export default async function AdminAiPage() {
  const [settings, accesses, calls] = await Promise.all([
    loadMcpSettings(),
    listAccesses(),
    prisma.mcpCall.findMany({ orderBy: { createdAt: "desc" }, take: 50, include: { user: { select: { name: true } } } }),
  ]);
  const { enabled } = settings;
  const url = mcpUrl();
  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-slate-900 dark:text-slate-100">KI-Anbindung</h1>
        <p className={`mt-2 ${mutedText}`}>
          Claude, ChatGPT und lokale KI-Programme können über MCP Schichtpläne lesen und Vorschläge ablegen. Ob sie
          mehr dürfen, legst du hier fest.
        </p>
      </div>
      <section className="panel space-y-4">
        <McpSwitch settings={settings} />
        <div className={mutedText}>
          <p className="font-medium text-slate-900 dark:text-slate-100">Was das Programm erfährt</p>
          <p className="mt-1">
            Veranstaltungen, Schichtpläne und die Namen der Helfer, dazu Wünsche, Tags, Erfahrung und ob jemand für
            eine Schicht infrage kommt. Nicht übertragen werden E-Mail-Adressen, Telefonnummern, die Altersstufe und
            Anmerkungen aus Absagen.
          </p>
          <p className="mt-2">
            Diese Daten gehen an den Anbieter der KI. Kläre vorher im Verein, ob das mit dem Datenschutz vereinbar ist.
            Bei einer KI auf dem eigenen Rechner bleiben sie dort.
          </p>
        </div>
      </section>
      <section className="panel">
        <h2 className={h2}>Verfügbare Funktionen</h2>
        <p className={`mt-1 ${mutedText}`}>
          {enabled
            ? "Diese Funktionen bietet EventDispo den Programmen an. Nach einer Änderung muss ein Programm eventuell neu verbunden werden."
            : "Die KI-Anbindung ist ausgeschaltet, deshalb ist gerade keine Funktion verfügbar."}
        </p>
        <ul className="mt-2 divide-y divide-slate-200 text-sm dark:divide-slate-700">
          {(Object.keys(MCP_TOOLS) as McpToolName[]).map((name) => {
            const available = isToolAvailable(name, settings);
            return (
              <li key={name} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2 py-3">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="font-medium text-slate-900 dark:text-slate-100">{MCP_TOOLS[name].title}</p>
                  <p className="text-slate-600 dark:text-slate-400">{MCP_TOOLS[name].info}</p>
                  <code className="break-all font-mono text-xs text-slate-600 dark:text-slate-400">{name}</code>
                </div>
                <span
                  className={`shrink-0 rounded-full px-2.5 py-0.5 text-xs font-semibold ${
                    available
                      ? "bg-emerald-100 text-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-100"
                      : "bg-slate-200 text-slate-800 dark:bg-slate-600 dark:text-slate-100"
                  }`}
                >
                  {available ? "Verfügbar" : enabled ? "Nicht erlaubt" : "Ausgeschaltet"}
                </span>
              </li>
            );
          })}
        </ul>
      </section>
      {enabled && (
        <section className="panel text-sm text-slate-700 dark:text-slate-300">
          <h2 className={h2}>Verbinden</h2>
          <p className="mt-2">
            Die Adresse lautet <code className="break-all font-mono">{url}</code>. Jeder, der plant, verbindet sein
            Programm selbst unter{" "}
            <Link href="/konto" className="font-medium text-brand-blue hover:underline dark:text-sky-400">
              Mein Konto
            </Link>
            .
          </p>
          {!url.startsWith("https://") && (
            <p className="mt-2 text-amber-800 dark:text-amber-300">
              Ohne HTTPS und öffentliche Adresse funktionieren nur Programme auf diesem Rechner. Claude und ChatGPT im
              Browser erreichen EventDispo so nicht.
            </p>
          )}
        </section>
      )}
      <section className="panel">
        <h2 className={h2}>Verbundene Programme</h2>
        <AiAccessList rows={accesses} showOwner />
      </section>
      <section className="panel">
        <h2 className={h2}>Letzte Zugriffe</h2>
        {calls.length === 0 ? (
          <p className={mutedText}>Noch keine.</p>
        ) : (
          <ul className="mt-2 max-h-96 divide-y divide-slate-200 overflow-y-auto text-sm dark:divide-slate-700">
            {calls.map((c) => (
              <li key={c.id} className="py-2">
                <p className="break-words text-slate-900 dark:text-slate-100">{c.action}</p>
                <p className="text-slate-600 dark:text-slate-400">
                  {format(c.createdAt, "d. MMM yyyy, HH:mm", { locale: de })}, {c.accessName} von {c.user.name}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
