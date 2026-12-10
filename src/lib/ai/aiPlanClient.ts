import { buildAiPlan, poiById } from "../aiPlan";
import type { AiPlan, AiPlanInput } from "../../types";
import type {
  AiFallbackReason, AiPlanAdjustment, AiPlanCustomPreferences, AiPlanMeta, AiPlanRequest, AiToolCall,
} from "./types";
import { isRecord, readPlanShape } from "./planShape";
import { itineraryMatchesDestinations, planSelectedDestinations } from "./destinations";
import { rotateActivities } from "./adjustPlan";

type InputError = "bad_request" | "payload_too_large" | "method_not_allowed";
type ClientFallbackReason = AiFallbackReason | "network_error";
export type AiPlanResult =
  | { state: "ok"; plan: AiPlan; meta: AiPlanMeta }
  | { state: "fallback"; plan: AiPlan; reason: ClientFallbackReason; meta?: AiPlanMeta; requestId?: string }
  | { state: "error"; error: InputError; fields: string[]; requestId?: string };

const fallbackReasons: readonly AiFallbackReason[] = [
  "local_only", "timeout", "quota_exceeded", "auth_required", "global_quota_exceeded", "daily_budget_exceeded",
  "monthly_budget_exceeded", "quota_unavailable", "llm_error", "tool_error", "invalid_output", "config_missing",
];

function readTool(value: unknown): AiToolCall | null {
  if (!isRecord(value)) return null;
  const { id, name, status, latencyMs, resultCount, errorCode } = value;
  if (typeof id !== "string" || (name !== "search_pois" && name !== "get_tour_by_theme")
    || (status !== "ok" && status !== "error") || typeof latencyMs !== "number"
    || !Number.isFinite(latencyMs) || latencyMs < 0) return null;
  return {
    id, name, status, latencyMs,
    ...(typeof resultCount === "number" && Number.isInteger(resultCount) ? { resultCount } : {}),
    ...(typeof errorCode === "string" && /^[A-Z_]{1,40}$/.test(errorCode) ? { errorCode } : {}),
  };
}

function safeRequestId(value: unknown): string | undefined {
  return typeof value === "string" && /^[\w-]{1,80}$/.test(value) ? value : undefined;
}

function readMeta(value: unknown): AiPlanMeta | undefined {
  if (!isRecord(value)) return undefined;
  const { source, model, latencyMs, quotaRemaining, toolCalls } = value;
  const requestId = safeRequestId(value["requestId"]);
  if ((source !== "llm" && source !== "fallback") || (typeof model !== "string" && model !== null)
    || typeof latencyMs !== "number" || !Number.isFinite(latencyMs) || latencyMs < 0
    || typeof quotaRemaining !== "number" || !Number.isInteger(quotaRemaining) || quotaRemaining < -1 || quotaRemaining > 20
    || !Array.isArray(toolCalls) || toolCalls.length > 2 || !requestId) return undefined;
  const tools = (toolCalls as unknown[]).map(readTool).filter((tool) => tool !== null);
  if (tools.length !== toolCalls.length) return undefined;
  return { source, model, latencyMs, quotaRemaining, toolCalls: tools, requestId };
}

function readFallbackReason(value: unknown): AiFallbackReason {
  return fallbackReasons.find((reason) => reason === value) ?? "invalid_output";
}

export async function requestAiPlan(
  input: AiPlanInput, variant: number, signal: AbortSignal, custom: AiPlanCustomPreferences,
  accessToken?: string, locale: "zh" | "en" = "en", adjust?: "new_activities", previousPlan?: AiPlan,
): Promise<AiPlanResult> {
  let requestId: string | undefined;
  const adjustment: AiPlanAdjustment | undefined = adjust === "new_activities" && previousPlan
    ? {
        kind: "new_activities",
        previous: previousPlan.days.map((day) => ({
          items: day.items.map((item) => ({
            poiId: item.poiId,
            start: item.start,
            durationMin: item.durationMin,
            transport: item.transport,
            ...(item.activity ? { activity: item.activity } : {}),
          })),
        })),
      }
    : undefined;
  function fallback(reason: ClientFallbackReason, meta?: AiPlanMeta): AiPlanResult {
    const plan = adjustment && previousPlan ? rotateActivities(previousPlan, locale)
      : custom.destinations?.length
        ? planSelectedDestinations(input, variant, custom.destinations, locale, custom.wish, custom.destinationSpread)
        : buildAiPlan(input, variant, custom.wish, locale);
    return { state: "fallback", reason, plan, ...(meta ? { meta } : {}), ...(requestId ? { requestId } : {}) };
  }

  if (import.meta.env["VITE_AI_PLANNING_ENABLED"] !== "true" || !accessToken) return fallback("local_only");

  const preferences: AiPlanInput = { ...input, interests: input.interests.length ? input.interests : ["History"] };
  let response: Response;
  try {
    const body: AiPlanRequest = { ...preferences, ...custom, locale, ...(adjustment ? { adjust: adjustment } : {}) };
    response = await fetch("/api/ai-plan", {
      method: "POST",
      headers: { "content-type": "application/json", authorization: "Bearer " + accessToken },
      body: JSON.stringify(body),
      redirect: "error",
      signal: AbortSignal.any([signal, AbortSignal.timeout(11_000)]),
    });
  } catch {
    signal.throwIfAborted();
    return fallback("network_error");
  }

  requestId = safeRequestId(response.headers.get("x-request-id"));
  const issue = response.status === 400 ? "bad_request" : response.status === 405 ? "method_not_allowed"
    : response.status === 413 ? "payload_too_large" : undefined;
  if (issue) {
    if (issue === "method_not_allowed") console.error("AI itinerary endpoint rejected POST.", requestId);
    const payload: unknown = issue === "bad_request" ? await response.json().catch(() => null) : null;
    const error = isRecord(payload) && isRecord(payload["error"]) ? payload["error"] : {};
    const fields = isRecord(error["fields"]) ? Object.keys(error["fields"]) : [];
    return { state: "error", error: issue, fields, ...(requestId ? { requestId } : {}) };
  }
  if (!response.ok) return fallback("network_error");

  const body: unknown = await response.json().catch(() => null);
  signal.throwIfAborted();
  if (!isRecord(body)) return fallback("invalid_output");
  const meta = readMeta(body["meta"]);
  requestId = meta?.requestId ?? requestId;
  if (body["status"] === "fallback" && body["plan"] === null) return fallback(readFallbackReason(body["fallbackReason"]), meta);
  const plan = body["plan"];
  if (body["status"] !== "ok" || meta?.source !== "llm" || !isRecord(plan)) return fallback("invalid_output", meta);

  const stops = custom.destinations;
  const route = readPlanShape(plan, preferences.days, stops?.length || adjustment ? 0 : 2);
  const destinationIds = new Set(stops?.map((stop) => stop.id) ?? []);
  const validStops = adjustment
    ? !stops?.length || route?.days.every((day) => day.items.every((item) => destinationIds.has(item.poiId)))
    : stops?.length ? itineraryMatchesDestinations(route?.days ?? [], stops, custom.destinationSpread)
      : route?.days.every((day) => day.items.every((item) => poiById.has(item.poiId)));
  if (!route || !validStops || typeof plan["plan_id"] !== "string" || typeof plan["created_at"] !== "string") {
    return fallback("invalid_output", meta);
  }
  if (stops?.length) {
    const selected = new Map(stops.map(stop => [stop.id, stop]));
    for (const day of route.days) for (const item of day.items) {
      const stop = selected.get(item.poiId)!;
      item.destination = stop;
      item.name = stop.name;
    }
  }
  return {
    state: "ok", meta,
    plan: { ...route, input: preferences, variant, plan_id: plan["plan_id"], created_at: plan["created_at"] },
  };
}
