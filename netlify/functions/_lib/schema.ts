import type {
  AiApiError, AiApiErrorCode, AiPlanAdjustment, AiPlanPreviousDay, AiPlanPreviousItem, AiPlanRequest,
} from "../../../src/types/phase2";
import { readDestination } from "../../../src/lib/ai/destinations";
import {
  isBudgetRange, isGroupSize, maxBudgetAmount, maxGroupSize, maxWishLength, normalizeWish,
} from "../../../src/lib/ai/preferences";

export function json(body: unknown, requestId: string, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set("x-request-id", requestId);
  if (!headers.has("cache-control")) headers.set("cache-control", "no-store");
  return Response.json(body, { ...init, headers });
}

export function apiError(
  requestId: string,
  status: number,
  code: AiApiErrorCode,
  message: string,
  fields?: Record<string, string>,
  headers?: HeadersInit,
): Response {
  const body: AiApiError = {
    error: { code, message, requestId, ...(fields ? { fields } : {}) },
  };
  return json(body, requestId, { status, ...(headers ? { headers } : {}) });
}

export function methodError(requestId: string, method: "GET" | "POST"): Response {
  return apiError(requestId, 405, "METHOD_NOT_ALLOWED", "Use " + method + ".", undefined, { Allow: method });
}

type JsonRequest = { ok: true; data: unknown } | { ok: false; response: Response };

export async function readJson(request: Request, requestId: string): Promise<JsonRequest> {
  const contentType = request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase();
  if (contentType !== "application/json") {
    return { ok: false, response: apiError(requestId, 400, "BAD_REQUEST", "Send application/json.") };
  }

  const maxBytes = 8_192;
  const tooLarge = () => apiError(requestId, 413, "PAYLOAD_TOO_LARGE", "The request must be 8 KB or less.");
  if (Number(request.headers.get("content-length")) > maxBytes) {
    return { ok: false, response: tooLarge() };
  }

  const reader = request.body?.getReader();
  if (!reader) {
    return { ok: false, response: apiError(requestId, 400, "BAD_REQUEST", "Send a JSON body.") };
  }

  try {
    const decoder = new TextDecoder("utf-8", { fatal: true });
    let jsonText = "";
    let bytes = 0;
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      bytes += chunk.value.length;
      if (bytes > maxBytes) {
        void reader.cancel().catch(() => {});
        return { ok: false, response: tooLarge() };
      }
      jsonText += decoder.decode(chunk.value, { stream: true });
    }
    jsonText += decoder.decode();
    const data: unknown = JSON.parse(jsonText);
    return { ok: true, data };
  } catch {
    return { ok: false, response: apiError(requestId, 400, "BAD_REQUEST", "Send valid JSON.") };
  } finally {
    reader.releaseLock();
  }
}

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

const interests = ["History", "Hutong", "Food", "Art", "Nature", "Nightlife"] as const satisfies readonly AiPlanRequest["interests"][number][];
const days = [1, 2, 3] as const satisfies readonly AiPlanRequest["days"][];
const paces = ["relaxed", "balanced", "packed"] as const satisfies readonly AiPlanRequest["pace"][];
const budgets = ["low", "medium", "high"] as const satisfies readonly AiPlanRequest["budget"][];
const groups = ["solo", "couple", "family", "friends"] as const satisfies readonly AiPlanRequest["group"][];

function isOneOf<T>(values: readonly T[], value: unknown): value is T {
  return values.some((candidate) => candidate === value);
}

type ValidatedRequest =
  | { ok: true; data: AiPlanRequest }
  | { ok: false; fields: Record<string, string> };

export function validateAiRequest(body: unknown): ValidatedRequest {
  if (!isRecord(body)) return { ok: false, fields: { body: "Send a JSON object." } };

  const fields: Record<string, string> = {};
  const {
    interests: chosen, days: tripDays, pace, budget, group, locale, budgetRange, groupSize, wish,
    destinationSpread, adjust,
  } = body;
  const validInterests = Array.isArray(chosen) && chosen.length >= 1 && chosen.length <= 6
    && chosen.every((item: unknown): item is AiPlanRequest["interests"][number] => isOneOf(interests, item));
  const validDays = isOneOf(days, tripDays);
  const validPace = isOneOf(paces, pace);
  const validBudget = isOneOf(budgets, budget);
  const validGroup = isOneOf(groups, group);
  const validLocale = locale === "en" || locale === "zh";
  const validSpread = destinationSpread === undefined || destinationSpread === "once" || destinationSpread === "split";
  const adjustment = adjust === undefined ? undefined : readAdjustment(adjust);
  const validAdjust = adjust === undefined || adjustment !== null;

  const validRange = budgetRange === undefined || isBudgetRange(budgetRange);
  const validSize = groupSize === undefined || isGroupSize(groupSize);
  const validWish = wish === undefined || (typeof wish === "string" && wish.length <= maxWishLength);
  const rawStops = body["destinations"];
  const stops = Array.isArray(rawStops) && rawStops.length <= 9
    ? rawStops.map(readDestination).filter((stop) => stop !== undefined) : [];
  const validStops = rawStops === undefined || (validDays && stops.length >= 1 && stops.length <= tripDays * 3
    && Array.isArray(rawStops) && stops.length === rawStops.length && new Set(stops.map((stop) => stop.id)).size === stops.length);

  if (validInterests && validDays && validPace && validBudget && validGroup && validLocale
    && validRange && validSize && validWish && validStops && validSpread && validAdjust) {
    const preferred = typeof wish === "string" ? normalizeWish(wish) : "";
    return {
      ok: true,
      data: {
        interests: chosen, days: tripDays, pace, budget, group, locale,
        ...(budgetRange === undefined ? {} : { budgetRange: { min: budgetRange.min, max: budgetRange.max } }),
        ...(groupSize === undefined ? {} : { groupSize }),
        ...(preferred ? { wish: preferred } : {}),
        ...(stops.length ? { destinations: stops } : {}),
        ...(destinationSpread === undefined ? {} : { destinationSpread }),
        ...(adjustment ? { adjust: adjustment } : {}),
      },
    };
  }
  if (!validInterests) fields["interests"] = "Choose one to six supported interests.";
  if (!validDays) fields["days"] = "Choose one to three days.";
  if (!validPace) fields["pace"] = "Choose relaxed, balanced or packed.";
  if (!validBudget) fields["budget"] = "Choose low, medium or high.";
  if (!validGroup) fields["group"] = "Choose solo, couple, family or friends.";
  if (!validLocale) fields["locale"] = "Use en or zh.";
  if (!validRange) fields["budgetRange"] = "Use an ordered range of whole yuan from 0 to " + maxBudgetAmount + ".";
  if (!validSize) fields["groupSize"] = "Enter a whole number from 1 to " + maxGroupSize + ".";
  if (!validWish) fields["wish"] = "Enter up to " + maxWishLength + " characters.";
  if (!validStops) fields["destinations"] = "Choose up to three distinct Beijing destinations per day.";
  if (!validSpread) fields["destinationSpread"] = "Use once or split.";
  if (!validAdjust) fields["adjust"] = "Use a supported itinerary adjustment.";
  return { ok: false, fields };
}

function readAdjustment(value: unknown): AiPlanAdjustment | null {
  if (!isRecord(value) || value["kind"] !== "new_activities" || !Array.isArray(value["previous"])) return null;
  const days = value["previous"];
  if (days.length < 1 || days.length > 3) return null;
  const previous: AiPlanPreviousDay[] = [];
  for (const rawDay of days) {
    if (!isRecord(rawDay) || !Array.isArray(rawDay["items"]) || rawDay["items"].length > 3) return null;
    const items: AiPlanPreviousItem[] = [];
    for (const rawItem of rawDay["items"]) {
      if (!isRecord(rawItem)) return null;
      const { poiId, start, durationMin, transport, activity } = rawItem;
      if (typeof poiId !== "string" || !/^[\w-]{1,64}$/.test(poiId)
        || typeof start !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(start)
        || typeof durationMin !== "number" || !Number.isInteger(durationMin) || durationMin < 30 || durationMin > 240
        || typeof transport !== "string" || !transport.trim() || transport.length > 40
        || (activity !== undefined && (typeof activity !== "string" || activity.length > 200))) return null;
      items.push({ poiId, start, durationMin, transport, ...(typeof activity === "string" ? { activity } : {}) });
    }
    previous.push({ items });
  }
  return { kind: "new_activities", previous };
}
