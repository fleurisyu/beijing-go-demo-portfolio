import { bearerToken, betaService, verifyBetaIdentity } from "./_lib/betaAuth";
import { isRecord, json, methodError, readJson } from "./_lib/schema";

export const config = { path: "/api/account/delete" };

export default async function handler(request: Request): Promise<Response> {
  const requestId = "req_" + crypto.randomUUID();
  const failure = (status: number, code: string) => json({ status: code }, requestId, { status });
  if (request.method !== "POST") return methodError(requestId, "POST");
  if (request.headers.get("origin") !== new URL(request.url).origin) return failure(403, "forbidden");
  const token = bearerToken(request);
  if (!token) return failure(401, "sign_in_required");
  const service = betaService(process.env);
  if (!service) return failure(503, "unavailable");
  const parsed = await readJson(request, requestId);
  if (!parsed.ok) return parsed.response;
  if (!isRecord(parsed.data) || parsed.data["confirm"] !== "DELETE") return failure(400, "confirmation_required");

  const signal = AbortSignal.timeout(7_000);
  try {
    const id = await verifyBetaIdentity(service, token, signal);
    if (!id) return failure(401, "sign_in_required");

    const profile = await service("/rest/v1/profiles?select=id&id=eq." + id, { signal }, token);
    if (profile.status === 401 || profile.status === 403) return failure(403, "forbidden");
    if (!profile.ok) return failure(503, "unavailable");
    const rows: unknown = await profile.json();
    const first: unknown = Array.isArray(rows) && rows.length === 1 ? rows[0] : null;
    if (!isRecord(first) || first["id"] !== id) return failure(403, "forbidden");

    const deleted = await service("/functions/v1/delete-own-account", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ confirm: "DELETE" }),
      signal,
    }, token);
    if (!deleted.ok) return failure(503, "unavailable");
    return new Response(null, { status: 204, headers: { "cache-control": "no-store", "x-request-id": requestId } });
  } catch {
    return failure(503, "unavailable");
  }
}
