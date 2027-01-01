import { appBaseUrl } from "@/lib/app-url";
import { isMcpEnabled, mcpUrl } from "@/lib/mcp-access";

/** Sagt KI-Programmen, wo sie sich für /mcp anmelden (RFC 9728). */
export async function GET(_req: Request, { params }: { params: Promise<{ path?: string[] }> }) {
  const path = (await params).path?.join("/") ?? "";
  if (!["", "mcp"].includes(path) || !(await isMcpEnabled())) return new Response(null, { status: 404 });
  return Response.json({
    resource: mcpUrl(),
    resource_name: "EventDispo",
    authorization_servers: [appBaseUrl()],
    bearer_methods_supported: ["header"],
  });
}
