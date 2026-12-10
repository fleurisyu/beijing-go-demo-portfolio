import { amapCredentials, mapProvider } from "./_lib/amap-config";
import { coordinatePair as readCoordinatePair, readAmapPayload, sameSite as isSameOrigin, upstreamCallback } from "./_lib/amap-js";
import { apiError, isRecord, json, methodError } from "./_lib/schema";

export const config = {
  path: ["/_AMapService/v4/map/styles", "/api/amap-coordinates"],
};

const stylePath = "/_AMapService/v4/map/styles";
const conversionPath = "/api/amap-coordinates";
const callbackPattern = /^[A-Za-z_$][\w$]*(?:\.[A-Za-z_$][\w$]*)*$/;

function convertedCoordinates(text: string, count: number): [number, number][] | null {
  try {
    const payload = readAmapPayload(text);
    if (!isRecord(payload) || payload["status"] !== "1" || typeof payload["locations"] !== "string") return null;
    const coordinates = payload["locations"].split(";").map(readCoordinatePair);
    return coordinates.length === count && coordinates.every((point) => point !== null) ? coordinates : null;
  } catch {
    return null;
  }
}

export default async function handler(request: Request): Promise<Response> {
  const requestId = "req_" + crypto.randomUUID();
  if (request.method !== "GET") return methodError(requestId, "GET");
  const url = new URL(request.url);
  const badRequest = () => apiError(requestId, 400, "BAD_REQUEST", "Use the itinerary map on this site.");
  if (!isSameOrigin(request, url) || url.search.length > 3_000) return badRequest();
  const useCoordinates = url.pathname === conversionPath;
  if (!useCoordinates && url.pathname !== stylePath) return badRequest();

  const locations = useCoordinates ? url.searchParams.get("locations") : null;
  const pairs = locations?.split(";");
  if (useCoordinates && (!pairs || pairs.length > 40 || pairs.some((pair) => !readCoordinatePair(pair)))) return badRequest();
  const callback = url.searchParams.get("callback");
  if (!useCoordinates && callback && (callback.length > 100 || !callbackPattern.test(callback))) return badRequest();

  const credentials = mapProvider(process.env) === "amap" ? amapCredentials(process.env) : null;
  if (!credentials) return apiError(requestId, 503, "INTERNAL", "The itinerary map is unavailable.");

  const upstream = useCoordinates ? new URL("https://restapi.amap.com/v3/assistant/coordinate/convert")
    : new URL("https://webapi.amap.com/v4/map/styles");
  // Use the verified JS API request format with the site's Web key.
  upstream.search = locations === null ? url.search : new URLSearchParams({
    platform: "JS", s: "rsv3", csid: crypto.randomUUID().toUpperCase(),
    coordsys: "gps", locations, callback: upstreamCallback,
  }).toString();
  upstream.searchParams.set("key", credentials.key);
  upstream.searchParams.set("jscode", credentials.securityCode);
  upstream.searchParams.delete("sig");

  try {
    const result = await fetch(upstream, {
      signal: AbortSignal.any([request.signal, AbortSignal.timeout(6_000)]),
      redirect: "error",
      headers: { referer: url.origin + "/" },
    });
    if (!result.ok) return apiError(requestId, 502, "INTERNAL", "The map provider could not respond.");
    const type = result.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase() ?? "";
    const safeTypes = ["application/json", "application/javascript", "text/javascript", "text/plain", "application/octet-stream"];
    if (!safeTypes.includes(type) || Number(result.headers.get("content-length")) > 2_000_000) {
      return apiError(requestId, 502, "INTERNAL", "The map provider returned an unsupported response.");
    }
    const bytes = await result.arrayBuffer();
    const text = new TextDecoder().decode(bytes);
    if (bytes.byteLength > 2_000_000 || text.includes(credentials.securityCode)) {
      return apiError(requestId, 502, "INTERNAL", "The map provider returned an unsupported response.");
    }
    if (pairs) {
      const coordinates = convertedCoordinates(text, pairs.length);
      if (!coordinates) return apiError(requestId, 502, "INTERNAL", "The map provider could not convert the coordinates.");
      return json({ coordinates }, requestId, { headers: { "x-content-type-options": "nosniff" } });
    }
    return new Response(bytes, {
      headers: { "content-type": type, "cache-control": "no-store", "x-request-id": requestId, "x-content-type-options": "nosniff" },
    });
  } catch {
    return apiError(requestId, 502, "INTERNAL", "The map provider could not respond.");
  }
}
