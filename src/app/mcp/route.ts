import { createMcpHandler } from "@modelcontextprotocol/server";
import { appBaseUrl } from "@/lib/app-url";
import { clientIp, networkKey } from "@/lib/ip";
import { findCaller, isMcpEnabled, type McpCaller } from "@/lib/mcp-access";
import { createEventDispoServer } from "@/lib/mcp-server";
import { countAttempt } from "@/lib/rate-limit";

const handler = createMcpHandler((ctx) => createEventDispoServer(ctx.authInfo!.extra!.caller as McpCaller), {
  onerror: (e) => console.error("MCP:", e.message),
});

function tooMany(seconds: number) {
  return Response.json({ error: "Zu viele Anfragen" }, { status: 429, headers: { "Retry-After": String(seconds) } });
}

async function serve(req: Request): Promise<Response> {
  if (!(await isMcpEnabled())) return Response.json({ error: "Nicht verfügbar" }, { status: 404 });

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
  return handler.fetch(req, { authInfo: { token: "", clientId: caller.accessId, scopes: [], extra: { caller } } });
}

export { serve as GET, serve as POST, serve as DELETE };
