import { readAmapPayload, upstreamCallback } from "./amap-js";
import { isRecord } from "./schema";

export async function lookupAmap(path: string, params: Record<string,string>, credentials: { key: string; securityCode: string },
  origin: string, signal: AbortSignal) {
  const url = new URL("https://restapi.amap.com/v3/" + path);
  url.search = new URLSearchParams({ ...params, platform: "JS", s: "rsv3", callback: upstreamCallback,
    key: credentials.key, jscode: credentials.securityCode, csid: crypto.randomUUID().toUpperCase() }).toString();
  const response = await fetch(url, { signal, redirect: "error", headers: { referer: origin + "/" } });
  const text = await response.text();
  if (!response.ok || text.length > 1024_000 || text.includes(credentials.securityCode)) throw new Error("MAP_RESPONSE");
  const data = readAmapPayload(text);
  if (!isRecord(data) || data["status"] !== "1") throw new Error("MAP_RESPONSE");
  return data;
}
