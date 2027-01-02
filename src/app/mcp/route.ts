import { createMcpHandler } from "@modelcontextprotocol/server";
import { appBaseUrl } from "@/lib/app-url";
import { clientIp, networkKey } from "@/lib/ip";
import { findCaller, loadMcpSettings, type McpCaller, type McpSettings } from "@/lib/mcp-access";
import { createEventDispoServer } from "@/lib/mcp-server";
import { countAttempt } from "@/lib/rate-limit";

const handler = createMcpHandler(
  (ctx) => {
    const { caller, settings } = ctx.authInfo!.extra as { caller: McpCaller; settings: McpSettings };
    return createEventDispoServer(caller, settings);
  },
  { onerror: (e) => console.error("MCP:", e.message) },
);

function tooMany(seconds: number) {
  return Response.json({ error: "Zu viele Anfragen" }, { status: 429, headers: { "Retry-After": String(seconds) } });
}

async function serve(req: Request): Promise<Response> {
  const settings = await loadMcpSettings();
  if (!settings.enabled) return Response.json({ error: "Nicht verfügbar" }, { status: 404 });

  const caller = await findCaller(req);
  if (!caller) {
    const wait = countAttempt([{ key: `mcp-abgelehnt:${networkKey(clientIp(req))}`, max: 100 }]);
    if (wait !== null) return tooMany(wait);
    return Response.json(
      { error: "Zugang fehlt oder ist abgelaufen" },
      {
        status: 401,
        headers: {
          "WWW-Authenticate": `Bearer resource_metadata="${appBaseUrl()}/.well-known/oauth-protected-resource/mcp"`,
        },
      },
    );
  }
  const wait = countAttempt([{ key: `mcp:${caller.accessId}`, max: 600 }]);
  if (wait !== null) return tooMany(wait);
  return handler.fetch(req, { authInfo: { token: "", clientId: caller.accessId, scopes: [], extra: { caller, settings } } });
}

export { serve as GET, serve as POST, serve as DELETE };
