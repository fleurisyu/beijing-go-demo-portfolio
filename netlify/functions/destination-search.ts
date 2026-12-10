import type { Destination } from "../../src/types";
import { inBeijing, readDestination } from "../../src/lib/ai/destinations";
import { amapCredentials } from "./_lib/amap-config";
import { coordinatePair } from "./_lib/amap-js";
import { plannerMapEndpoint } from "./_lib/planner-map-origin";
import { lookupAmap } from "./_lib/amap-lookup";
import { apiError, isRecord, json, methodError, readJson } from "./_lib/schema";

export const config = { path: "/api/destination-search", rateLimit: {
  windowLimit: 20, windowSize: 60, aggregateBy: ["ip", "domain"], action: "rate_limit",
} };

function placeKind(type: string): Destination["kind"] {
  if (/学校|大学|school|university/i.test(type)) return "education";
  if (/博物馆|展览|文化|museum/i.test(type)) return "culture";
  if (/餐饮|餐厅|restaurant/i.test(type)) return "dining";
  if (/公园|风景|park/i.test(type)) return "park";
  return "place";
}

export default plannerMapEndpoint(async function handler(request: Request) {
  const requestId = "req_" + crypto.randomUUID();
  const origin = new URL(request.url);
  if (request.method !== "POST") return methodError(requestId, "POST");
  const body = await readJson(request, requestId);
  if (!body.ok) return body.response;
  const query = isRecord(body.data) && typeof body.data["query"] === "string" ? body.data["query"].trim() : "";
  if (!query || query.length > 80) return apiError(requestId, 400, "BAD_REQUEST", "Enter a place name of up to 80 characters.");
  const credentials = amapCredentials(process.env);
  if (!credentials) return apiError(requestId, 503, "INTERNAL", "Place search is unavailable.");
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(8_000)]);
  async function lookup(path: string, params: Record<string, string>) {
    return lookupAmap(path, params, credentials!, origin.origin, signal);
  }
  try {
    const result = await lookup("place/text", { keywords: query, city: "110000", citylimit: "true",
      offset: "6", page: "1", extensions: "base" });
    if (!Array.isArray(result["pois"])) throw new Error("MAP_RESPONSE");
    let candidates = result["pois"];
    if (!candidates.length) {
      const tips = await lookup("assistant/inputtips", { keywords: query, city: "北京", citylimit: "true" });
      if (!Array.isArray(tips["tips"])) throw new Error("MAP_RESPONSE");
      candidates = tips["tips"];
    }
    const places: Destination[] = [];
    if (isRecord(body.data) && body.data["address"] === true) {
      const geocode = await lookup("geocode/geo", { address: query, city: "北京" }).catch(() => null);
      const hits = geocode?.["geocodes"];
      const hit = Array.isArray(hits) ? hits[0] : undefined;
      if (isRecord(hit) && /^11\d{4}$/.test(String(hit["adcode"])) && typeof hit["location"] === "string"
        && typeof hit["formatted_address"] === "string" && !["省","市","区县"].includes(String(hit["level"]))) {
        const point = coordinatePair(hit["location"]);
        if (point && inBeijing(...point)) candidates = [{ id: "geo" + hit["location"].replace(/\D/g,""),
          name: hit["formatted_address"], location: hit["location"], adcode: hit["adcode"] }, ...candidates];
      }
    }
    for (const poi of candidates.slice(0, 6)) {
      if (!isRecord(poi)) continue;
      const districtCode = String(poi["adcode"] ?? "");
      if (districtCode && !/^11\d{4}$/.test(districtCode)) continue;
      const point = typeof poi["location"] === "string" && coordinatePair(poi["location"]);
      if (!point || !inBeijing(...point) || typeof poi["id"] !== "string") continue;
      const place = readDestination({ id: "amap-" + poi["id"], name: poi["name"], kind: placeKind(String(poi["type"])),
        address: [poi["adname"] ?? poi["district"], poi["address"]].filter(v => typeof v === "string" && v).join(" · ").slice(0, 160),
        lng: point[0], lat: point[1], amap: point });
      if (place && !places.some(p => p.id === place.id)) places.push(place);
    }
    if (!places.length && candidates.length) {
      const first: unknown = candidates[0];
      // Only provider field names/types, never the query, address, coordinates or credentials.
      if (isRecord(first)) console.info(JSON.stringify({ event: "unrecognized_amap_place", requestId,
        fields: Object.keys(first).filter(k => /^[a-z_]{1,32}$/i.test(k)).slice(0, 60),
        locationType: typeof first["location"], idType: typeof first["id"], adcodeType: typeof first["adcode"] }));
      throw new Error("MAP_PLACE_FORMAT");
    }
    if (places.length) {
      // AMap draws the native GCJ-02 point. Estimate WGS84 for the alternate renderer using the provider's local offset.
      const shifts = await lookup("assistant/coordinate/convert", { coordsys: "gps",
        locations: places.map(p => p.amap!.join(",")).join(";") });
      const shifted = typeof shifts["locations"] === "string" ? shifts["locations"].split(";").map(coordinatePair) : [];
      if (shifted.length !== places.length) throw new Error("MAP_COORDINATES");
      places.forEach((place, i) => {
        const shiftedPoint = shifted[i];
        if (!shiftedPoint || Math.abs(place.lng - shiftedPoint[0]) > 0.02 || Math.abs(place.lat - shiftedPoint[1]) > 0.02) {
          throw new Error("MAP_COORDINATES");
        }
        place.lng = Number((2 * place.lng - shiftedPoint[0]).toFixed(6));
        place.lat = Number((2 * place.lat - shiftedPoint[1]).toFixed(6));
      });
    }
    return json({ places }, requestId);
  } catch {
    return apiError(requestId, 502, "INTERNAL", "Beijing place search is temporarily unavailable.");
  }
});
