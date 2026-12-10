export const upstreamCallback = "jsonp_0_0_";

export function sameSite(request: Request, url: URL): boolean {
  const origin = request.headers.get("origin");
  const referer = request.headers.get("referer");
  if (origin && origin !== url.origin || request.headers.get("sec-fetch-site") === "cross-site") return false;
  if (!referer) return request.headers.get("sec-fetch-site") === "same-origin" || origin === url.origin;
  try { return new URL(referer).origin === url.origin; } catch { return false; }
}

export function coordinatePair(pair: string): [number, number] | null {
  if (!/^-?\d{1,3}(?:\.\d+)?,-?\d{1,2}(?:\.\d+)?$/.test(pair)) return null;
  const [lng, lat] = pair.split(",").map(Number);
  return lng !== undefined && lat !== undefined && Math.abs(lng) <= 180 && Math.abs(lat) <= 90 ? [lng, lat] : null;
}

export function readAmapPayload(text: string): unknown {
  const body = text.trim().replace(/^\/\*\*\/\s*/, "").replace(/;\s*$/, "");
  const wrapped = body.startsWith(upstreamCallback + "(") && body.endsWith(")");
  return JSON.parse(wrapped ? body.slice(upstreamCallback.length + 1, -1) : body);
}
