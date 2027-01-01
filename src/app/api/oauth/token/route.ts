import { clientIp, networkKey } from "@/lib/ip";
import { ACCESS_TOKEN_SECONDS, isMcpEnabled, isOwnResource, redeemCode, refreshAccess } from "@/lib/mcp-access";
import { countAttempt } from "@/lib/rate-limit";

const noStore = { "Cache-Control": "no-store" };
const fail = (error: string) => Response.json({ error }, { status: 400, headers: noStore });

/** Tauscht Code oder Refresh-Token gegen ein neues Token-Paar. */
export async function POST(req: Request) {
  if (!(await isMcpEnabled())) return new Response(null, { status: 404 });
  const wait = countAttempt([{ key: `mcp-token:${networkKey(clientIp(req))}`, max: 300 }]);
  if (wait !== null) {
    return Response.json({ error: "temporarily_unavailable" }, { status: 429, headers: { "Retry-After": String(wait) } });
  }
  const p = new URLSearchParams(await req.text());
  const get = (name: string) => p.get(name) ?? "";
  if (!isOwnResource(get("resource"))) return fail("invalid_target");

  let tokens: Awaited<ReturnType<typeof redeemCode>>;
  if (get("grant_type") === "authorization_code") {
    tokens = await redeemCode({
      code: get("code"),
      clientId: get("client_id"),
      redirectUri: get("redirect_uri"),
      verifier: get("code_verifier"),
    });
  } else if (get("grant_type") === "refresh_token") {
    tokens = await refreshAccess(get("refresh_token"), get("client_id"));
  } else {
    return fail("unsupported_grant_type");
  }
  if (!tokens) return fail("invalid_grant");
  return Response.json(
    {
      access_token: tokens.accessToken,
      refresh_token: tokens.refreshToken,
      token_type: "Bearer",
      expires_in: ACCESS_TOKEN_SECONDS,
    },
    { headers: noStore },
  );
}
