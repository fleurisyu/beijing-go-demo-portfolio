import { itineraryPlaceNames, itineraryPlaces } from "../../../src/lib/ai/catalog";
import { tours } from "../../../src/mocks";
import type { AiToolCall, AiToolName } from "../../../src/types/phase2";
import { isRecord } from "./schema";

const themes = ["History", "Hutong", "Food", "Art", "Nature", "Nightlife"] as const;
const categories = ["attraction", "restaurant", "souvenir"] as const;
const durations = ["half_day", "one_day", "multi_day"] as const;

export const toolDefinitions = [
  {
    type: "function",
    function: {
      name: "search_pois",
      description: "Search the read-only Beijing catalog for places. All filters are optional.",
      parameters: {
        type: "object",
        properties: {
          query: { type: "string", description: "A place name or district." },
          category: { type: "string", enum: categories },
          tags: { type: "array", items: { type: "string", enum: themes }, maxItems: 6 },
          limit: { type: "integer", minimum: 1, maximum: 8 },
        },
        additionalProperties: false,
      },
    },
  },
  {
    type: "function",
    function: {
      name: "get_tour_by_theme",
      description: "Find examples of published tours by a supported theme.",
      parameters: {
        type: "object",
        properties: {
          theme: { type: "string", enum: themes },
          duration: { type: "string", enum: durations },
          limit: { type: "integer", minimum: 1, maximum: 8 },
        },
        required: ["theme"],
        additionalProperties: false,
      },
    },
  },
] as const;

export interface ModelToolCall {
  id: string;
  type: "function";
  function: { name: AiToolName; arguments: string };
}

export function toolCall(value: unknown): ModelToolCall | null {
  if (!isRecord(value)) return null;
  const { id, type, function: fn } = value;
  if (type !== "function" || typeof id !== "string" || !/^[\w-]{1,100}$/.test(id) || !isRecord(fn)) return null;
  const { name, arguments: args } = fn;
  if ((name !== "search_pois" && name !== "get_tour_by_theme") || typeof args !== "string") return null;
  return { id, type, function: { name, arguments: args } };
}

export const availablePlaces = itineraryPlaces.filter((poi) => poi.status === "online");
export const placeNames: ReadonlyMap<string, string> = new Map(
  availablePlaces.map((poi) => [poi.poi_id, poi.name_en]),
);

function isMember(values: readonly string[], value: unknown): value is string {
  return typeof value === "string" && values.includes(value);
}

function queryTool(name: AiToolName, args: Record<string, unknown>) {
  const rawLimit = args["limit"] === undefined ? 6 : args["limit"];
  if (typeof rawLimit !== "number" || !Number.isInteger(rawLimit) || rawLimit < 1 || rawLimit > 8) return null;

  if (name === "get_tour_by_theme") {
    const { theme, duration } = args;
    if (Object.keys(args).some((key) => !["theme", "duration", "limit"].includes(key))
      || !isMember(themes, theme) || (duration !== undefined && !isMember(durations, duration))) return null;
    const results = tours
      .filter((tour) => tour.status === "online" && tour.theme === theme && (!duration || tour.duration === duration))
      .slice(0, rawLimit)
      .map((tour) => ({
        id: tour.tour_id, name: tour.title_en, theme: tour.theme, duration: tour.duration,
        poiIds: tour.itinerary.map((item) => item.poi_id).filter((id) => placeNames.has(id)).slice(0, 8),
      }));
    return { tours: results, count: results.length };
  }

  const { query, category, tags } = args;
  if (Object.keys(args).some((key) => !["query", "category", "tags", "limit"].includes(key))
    || (query !== undefined && (typeof query !== "string" || query.length > 80))
    || (category !== undefined && !isMember(categories, category))
    || (tags !== undefined && (!Array.isArray(tags) || tags.length > 6
      || !tags.every((tag: unknown) => isMember(themes, tag))))) return null;

  const text = typeof query === "string" ? query.trim().toLowerCase() : "";
  const selected: unknown[] = Array.isArray(tags) ? tags : [];
  const results = availablePlaces
    .filter((poi) => (!category || poi.category === category)
      && (!selected.length || poi.tags.some((tag) => selected.includes(tag)))
      && (!text || [...itineraryPlaceNames(poi), poi.location.region].some((part) => part.toLowerCase().includes(text))))
    .slice(0, rawLimit)
    .map((poi) => ({
      id: poi.poi_id, name: poi.name_en, category: poi.category, tags: poi.tags,
      location: { lat: poi.location.lat, lng: poi.location.lng, region: poi.location.region },
    }));
  return { pois: results, count: results.length };
}

export function runTool(call: ModelToolCall, timeoutMs: number) {
  const started = performance.now();
  const detail = { id: call.id, name: call.function.name };
  let errorCode = "TOOL_BAD_ARGS";
  try {
    const args: unknown = call.function.arguments.length <= 1_024 ? JSON.parse(call.function.arguments) : null;
    const results = isRecord(args) ? queryTool(call.function.name, args) : null;
    const elapsed = performance.now() - started;
    if (elapsed >= timeoutMs) errorCode = "TOOL_TIMEOUT";
    else if (results) {
      const meta: AiToolCall = { ...detail, status: "ok", latencyMs: Math.round(elapsed), resultCount: results.count };
      return { meta, results };
    }
  } catch (error) {
    if (!(error instanceof SyntaxError)) errorCode = "TOOL_QUERY_FAILED";
  }
  const meta: AiToolCall = { ...detail, status: "error", latencyMs: Math.round(performance.now() - started), errorCode };
  return { meta, results: null };
}
