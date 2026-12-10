import type { MapConfig } from "../../src/types/phase2";
import { amapCredentials, amapStyle, mapProvider } from "./_lib/amap-config";
import { json, methodError } from "./_lib/schema";

export const config = { path: "/api/map-config" };

const defaultMapboxStyle = "mapbox://styles/mapbox/light-v11";
const mapboxTokenPattern = /^pk\.[\w-]+\.[\w-]+$/;
const mapboxStylePattern = /^mapbox:\/\/styles\/[\w-]+\/[\w-]+(?:\/draft)?$/;

function mapConfig(env: NodeJS.ProcessEnv): MapConfig {
  const provider = mapProvider(env);
  if (provider === "amap") {
    const credentials = amapCredentials(env);
    if (credentials) {
      return { provider, enabled: true, publicToken: credentials.key, styleUrl: amapStyle, attribution: true };
    }
    return { provider: "placeholder", enabled: false, publicToken: null, styleUrl: amapStyle, attribution: true, reason: "no_token" };
  }

  const configuredStyle = env["MAPBOX_STYLE_URL"]?.trim();
  const styleUrl = configuredStyle && mapboxStylePattern.test(configuredStyle) ? configuredStyle : defaultMapboxStyle;
  const token = env["MAPBOX_PUBLIC_TOKEN"]?.trim();
  if (provider === "mapbox" && token && mapboxTokenPattern.test(token)) {
    return { provider, enabled: true, publicToken: token, styleUrl, attribution: true };
  }
  const reason = provider === "mapbox" ? "no_token" : "config_disabled";
  return { provider: "placeholder", enabled: false, publicToken: null, styleUrl, attribution: true, reason };
}

export default function handler(request: Request): Response {
  const requestId = "req_" + crypto.randomUUID();
  if (request.method !== "GET") return methodError(requestId, "GET");
  const settings = mapConfig(process.env);
  return json(settings, requestId, {
    headers: { "cache-control": settings.enabled ? "public, max-age=300" : "no-store" },
  });
}
