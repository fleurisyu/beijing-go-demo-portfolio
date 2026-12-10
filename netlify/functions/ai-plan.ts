import type { AiFallbackReason, AiPlanFallback, AiPlanSuccess } from "../../src/types/phase2";
import { bearerToken, betaService, verifyBetaIdentity } from "./_lib/betaAuth";
import { readAiConfig } from "./_lib/config";
import { generatePlan } from "./_lib/llm";
import { logAiEvent, type AiMetrics } from "./_lib/logger";
import { reserveQuota } from "./_lib/quota";
import { apiError, json, methodError, readJson, validateAiRequest } from "./_lib/schema";

export const config = { path: "/api/ai-plan" };

export default async function handler(request: Request): Promise<Response> {
  const requestId = "req_" + crypto.randomUUID();
  const started = Date.now();
  if (request.method !== "POST") return methodError(requestId, "POST");
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) {
    return apiError(requestId, 400, "BAD_REQUEST", "Use the same site as the itinerary planner.");
  }
  const parsed = await readJson(request, requestId);
  if (!parsed.ok) return parsed.response;
  const validated = validateAiRequest(parsed.data);
  if (!validated.ok) {
    return apiError(requestId, 400, "BAD_REQUEST", "Correct the indicated fields.", validated.fields);
  }

  const settings = readAiConfig(process.env);
  const { locale, budgetRange, groupSize, wish, destinations, destinationSpread, adjust, ...input } = validated.data;
  const custom = {
    ...(destinations ? { destinations } : {}),
    ...(destinationSpread ? { destinationSpread } : {}),
    ...(budgetRange ? { budgetRange } : {}),
    ...(groupSize !== undefined ? { groupSize } : {}),
    ...(wish ? { wish } : {}),
  };
  const metrics: AiMetrics = { toolCalls: [] };
  const elapsed = () => Date.now() - started;
  const logContext = { requestId, metrics, debug: settings?.debug ?? false };

  function fallback(reason: AiFallbackReason, remaining: number, errorCode?: string) {
    logAiEvent({ ...logContext, latencyMs: elapsed(), status: "fallback", fallbackReason: reason,
      ...(errorCode ? { errorCode } : {}) });
    const body: AiPlanFallback = {
      status: "fallback",
      plan: null,
      fallbackReason: reason,
      meta: {
        source: "fallback", model: null, latencyMs: elapsed(), toolCalls: metrics.toolCalls,
        quotaRemaining: remaining, requestId,
      },
    };
    return json(body, requestId);
  }

  if (process.env["BETA_AI_ENABLED"] !== "true") return fallback("local_only", -1);
  const token = bearerToken(request);
  if (!token) return fallback("auth_required", -1);
  const service = betaService(process.env);
  if (!settings || !service) return fallback("config_missing", -1, !settings ? "CONFIG_LLM_KEY" : "CONFIG_SUPABASE_KEY");

  const deadline = AbortSignal.any([request.signal, AbortSignal.timeout(9_000)]);
  let quota: Awaited<ReturnType<typeof reserveQuota>>;
  try {
    const userId = await verifyBetaIdentity(service, token, deadline);
    if (!userId) return fallback("auth_required", -1);
    quota = await reserveQuota(service, token, settings.quota, deadline);
  } catch {
    return fallback("quota_unavailable", -1, "BETA_ADMISSION_UNAVAILABLE");
  }
  if (quota.status !== "allowed") return fallback(quota.status, quota.remaining);
  metrics.budgetWarning = quota.budgetWarning;
  const result = await generatePlan(settings, input, custom, requestId, deadline, metrics, locale, adjust);
  if (result.status === "fallback") return fallback(result.reason, quota.remaining, metrics.llmErrorCode);

  const body: AiPlanSuccess = {
    status: "ok",
    plan: result.plan,
    meta: {
      source: "llm", model: settings.llm.model, latencyMs: elapsed(),
      toolCalls: metrics.toolCalls, quotaRemaining: quota.remaining, requestId,
    },
  };
  logAiEvent({ ...logContext, latencyMs: elapsed(), status: "ok" });
  return json(body, requestId);
}
