import { z } from "zod";
import { clientIp, networkKey } from "@/lib/ip";
import { isAllowedRedirect, isMcpEnabled, registerClient } from "@/lib/mcp-access";
import { countAttempt } from "@/lib/rate-limit";

const schema = z.object({
  client_name: z.string().trim().min(1).max(100).catch("KI-Programm"),
  redirect_uris: z.array(z.string().max(1000).refine(isAllowedRedirect)).min(1).max(10),
});

/** Registriert ein KI-Programm (RFC 7591). Zugriff bekommt es erst, wenn sich jemand anmeldet und zustimmt. */
export async function POST(req: Request) {
  if (!(await isMcpEnabled())) return new Response(null, { status: 404 });
  const wait = countAttempt([{ key: `mcp-register:${networkKey(clientIp(req))}`, max: 20 }]);
  if (wait !== null) {
    return Response.json({ error: "temporarily_unavailable" }, { status: 429, headers: { "Retry-After": String(wait) } });
  }
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return Response.json(
      { error: "invalid_redirect_uri", error_description: "redirect_uris müssen https oder localhost verwenden." },
      { status: 400 },
    );
  }
  const client = await registerClient(parsed.data.client_name, parsed.data.redirect_uris);
  return Response.json(
    {
      client_id: client.id,
      client_id_issued_at: Math.floor(client.createdAt.getTime() / 1000),
      client_name: client.name,
      redirect_uris: client.redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    },
    { status: 201, headers: { "Cache-Control": "no-store" } },
  );
}
