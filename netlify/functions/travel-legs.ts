import { inBeijing } from "../../src/lib/ai/destinations";
import { amapCredentials } from "./_lib/amap-config";
import { coordinatePair } from "./_lib/amap-js";
import { plannerMapEndpoint } from "./_lib/planner-map-origin";
import { lookupAmap } from "./_lib/amap-lookup";
import { apiError, isRecord, json, methodError, readJson } from "./_lib/schema";

export const config = { path: "/api/travel-legs", rateLimit: {
  windowLimit: 20, windowSize: 60, aggregateBy: ["ip","domain"], action: "rate_limit",
} };

export default plannerMapEndpoint(async function handler(request: Request) {
  const id = "req_" + crypto.randomUUID();
  const origin = new URL(request.url);
  if (request.method !== "POST") return methodError(id, "POST");
  const body = await readJson(request,id);
  if (!body.ok) return body.response;
  const payload = isRecord(body.data) ? body.data : {};
  const mode = payload["mode"], points = payload["points"];
  if ((mode !== "walking" && mode !== "driving") || !Array.isArray(points) || points.length < 2 || points.length > 4
    || !points.every(p => isRecord(p) && typeof p["native"] === "boolean" && inBeijing(p["lng"],p["lat"]))) {
    return apiError(id,400,"BAD_REQUEST","Choose two to four Beijing points.");
  }
  const credentials = amapCredentials(process.env);
  if (!credentials) return apiError(id,503,"INTERNAL","Routing unavailable.");
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(9500)]);
  const lookup = (path: string, params: Record<string,string>) => lookupAmap(path, params, credentials, origin.origin, signal);
  try {
    const coords = points.map(p => p.lng.toFixed(6) + "," + p.lat.toFixed(6));
    const missing = coords.flatMap((coord,i) => points[i].native ? [] : [{ coord,i }]);
    if (missing.length) {
      const data = await lookup("assistant/coordinate/convert", { coordsys: "gps", locations: missing.map(p=>p.coord).join(";") });
      const shifted = String(data["locations"]).split(";");
      if (shifted.length !== missing.length) throw Error("coordinates");
      missing.forEach(({i},j) => {
        const pair = coordinatePair(shifted[j] ?? "");
        if (!pair || !inBeijing(...pair)) throw Error("coordinates");
        coords[i] = pair.join(",");
      });
    }
    const legs = await Promise.all(coords.slice(1).map(async(destination,i) => {
      if (destination === coords[i]) return { meters: 0, seconds: 0 };
      try {
        const data = await lookup("direction/" + mode, { origin: coords[i]!, destination, extensions: "base" });
        const paths = isRecord(data["route"]) && data["route"]["paths"];
        const route = Array.isArray(paths) && paths[0];
        if (!isRecord(route) || !/^\d+$/.test(String(route["distance"])) || !/^\d+$/.test(String(route["duration"]))) return null;
        return { meters: Number(route["distance"]), seconds: Number(route["duration"]) };
      } catch { return null; }
    }));
    return json({ legs },id,{ headers: { "cache-control":"no-store" } });
  } catch { return apiError(id,502,"INTERNAL","Routing unavailable."); }
});
