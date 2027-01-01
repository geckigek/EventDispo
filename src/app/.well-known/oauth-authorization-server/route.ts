import { appBaseUrl } from "@/lib/app-url";
import { isMcpEnabled } from "@/lib/mcp-access";

/** Beschreibt die Anmeldung für KI-Programme (RFC 8414). */
export async function GET() {
  if (!(await isMcpEnabled())) return new Response(null, { status: 404 });
  const base = appBaseUrl();
  return Response.json({
    issuer: base,
    authorization_endpoint: `${base}/oauth/authorize`,
    token_endpoint: `${base}/api/oauth/token`,
    registration_endpoint: `${base}/api/oauth/register`,
    response_types_supported: ["code"],
    grant_types_supported: ["authorization_code", "refresh_token"],
    code_challenge_methods_supported: ["S256"],
    token_endpoint_auth_methods_supported: ["none"],
    authorization_response_iss_parameter_supported: true,
  });
}
