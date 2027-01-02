import type { McpSettings } from "@/lib/mcp-access";

type McpTool = {
  title: string;
  /** Kurze Erklärung für die Seite „KI-Anbindung“; die KI bekommt eine eigene Beschreibung. */
  info: string;
  /** Erlaubnis, ohne die es die Funktion nicht gibt */
  needs?: "canApply" | "canSend";
};

/** Alle Funktionen der KI-Anbindung, für den MCP-Server und die Anzeige in der Administration */
export const MCP_TOOLS = {
  list_events: { title: "Veranstaltungen auflisten", info: "Nur die, die das verbundene Konto planen darf." },
  get_schedule: { title: "Schichtplan lesen", info: "Schichten, freie Plätze und wer eingeteilt ist." },
  find_candidates: { title: "Passende Personen finden", info: "Je Schicht, mit Wünschen, Tags und Erfahrung." },
  suggest_plan: { title: "Plan berechnen", info: "Nach denselben Regeln wie „Plan vorschlagen“. Speichert nichts." },
  save_proposal: { title: "Vorschlag ablegen", info: "Wartet im Schichtplan auf die Prüfung und ändert ihn nicht." },
  get_proposal: { title: "Vorschlag ansehen", info: "Zeigt den abgelegten Vorschlag und was daran nicht mehr passt." },
  apply_proposal: {
    title: "Vorschlag in den Schichtplan übernehmen",
    info: "Trägt die Personen ein. Es geht keine E-Mail raus.",
    needs: "canApply",
  },
  list_open_requests: {
    title: "Offene Anfragen auflisten",
    info: "Wer eingeteilt, aber noch nicht angefragt ist. Verschickt nichts.",
    needs: "canSend",
  },
  send_requests: {
    title: "Anfragen per E-Mail verschicken",
    info: "Schickt echte E-Mails an eingeteilte Helfer.",
    needs: "canSend",
  },
} satisfies Record<string, McpTool>;

export type McpToolName = keyof typeof MCP_TOOLS;

export function isToolAvailable(name: McpToolName, settings: McpSettings): boolean {
  const { needs }: McpTool = MCP_TOOLS[name];
  return settings.enabled && (!needs || settings[needs]);
}
