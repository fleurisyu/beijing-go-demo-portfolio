// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import amapService from "../../netlify/functions/amap-service";
import mapConfig from "../../netlify/functions/map-config";
import { itineraryMapData } from "../lib/map/itinerary";

const endpoint = "https://preview.example/api/map-config";
const submit = (method = "GET") => mapConfig(new Request(endpoint, { method }));

describe("Phase 2 map", () => {
  beforeEach(() => {
    vi.stubEnv("MAP_PROVIDER", "mapbox");
    vi.stubEnv("AMAP_JS_KEY", "");
    vi.stubEnv("AMAP_SECURITY_JS_CODE", "");
    vi.stubEnv("MAPBOX_STYLE_URL", "");
    vi.stubEnv("MAPBOX_PUBLIC_TOKEN", "");
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("defaults to AMap and returns only its browser key when configured", async () => {
    const key = "public_amap_key_fixture";
    const securityCode = "private_amap_code_fixture";
    vi.stubEnv("MAP_PROVIDER", "");
    vi.stubEnv("AMAP_JS_KEY", key);
    vi.stubEnv("MAPBOX_PUBLIC_TOKEN", "pk.fixture.signature");
    const unconfigured = submit();
    expect(unconfigured.headers.get("cache-control")).toBe("no-store");
    await expect(unconfigured.json()).resolves.toMatchObject({
      provider: "placeholder", enabled: false, publicToken: null, reason: "no_token",
    });

    vi.stubEnv("AMAP_SECURITY_JS_CODE", securityCode);
    const body: unknown = await submit().json();
    expect(body).toEqual({
      provider: "amap", enabled: true, publicToken: key,
      styleUrl: "amap://styles/normal", attribution: true,
    });
    expect(JSON.stringify(body)).not.toContain(securityCode);
  });

  it("returns coordinates as JSON from an AMap script response without returning the callback or key", async () => {
    const securityCode = "private_amap_code_fixture";
    vi.stubEnv("MAP_PROVIDER", "amap");
    vi.stubEnv("AMAP_JS_KEY", "public_amap_key_fixture");
    vi.stubEnv("AMAP_SECURITY_JS_CODE", securityCode);
    const payload = {
      status: "1", info: "ok", infocode: "10000", locations: "116.395243869358,39.946401095921;116.413,39.883",
    };
    const upstream = vi.fn(async (url: URL) => {
      expect(url.origin + url.pathname).toBe("https://restapi.amap.com/v3/assistant/coordinate/convert");
      expect(url.searchParams.get("jscode")).toBe(securityCode);
      expect(url.searchParams.get("locations")).toBe("116.397,39.916;116.407,39.882");
      expect(url.searchParams.get("platform")).toBe("JS");
      expect(url.searchParams.get("coordsys")).toBe("gps");
      const callback = url.searchParams.get("callback");
      expect(callback).toMatch(/^jsonp_\d+_\d+_$/);
      return new Response(callback + "(" + JSON.stringify(payload, null, 2) + ")",
        { headers: { "content-type": "application/json" } });
    });
    vi.stubGlobal("fetch", upstream);
    const url = "https://preview.example/api/amap-coordinates?locations=116.397,39.916;116.407,39.882";

    const external = await amapService(new Request(url, { headers: { referer: "https://other.example/" } }));
    expect(external.status).toBe(400);
    expect(upstream).not.toHaveBeenCalled();

    const reply = await amapService(new Request(url, { headers: { "sec-fetch-site": "same-origin" } }));
    expect(reply.status).toBe(200);
    expect(upstream).toHaveBeenCalledOnce();
    expect(reply.headers.get("content-type")).toMatch(/^application\/json/);
    expect(reply.headers.get("cache-control")).toBe("no-store");
    await expect(reply.json()).resolves.toEqual({ coordinates: [[116.395243869358, 39.946401095921], [116.413, 39.883]] });

    upstream.mockResolvedValueOnce(new Response("otherCallback(" + JSON.stringify(payload) + ")",
      { headers: { "content-type": "application/json" } }));
    const invalidReply = await amapService(new Request(url, { headers: { "sec-fetch-site": "same-origin" } }));
    expect(invalidReply.status).toBe(502);
  });

  it.each(["private_amap_code_fixture", "sk-preview-model-key-fixture", "sb_secret_preview-fixture"])(
    "keeps the map disabled when a private credential is used as the Web Key", async (key) => {
      vi.stubEnv("MAP_PROVIDER", "amap");
      vi.stubEnv("AMAP_JS_KEY", key);
      vi.stubEnv("AMAP_SECURITY_JS_CODE", "private_amap_code_fixture");
      await expect(submit().json()).resolves.toMatchObject({ enabled: false, publicToken: null });
    },
  );

  it("publishes only a public token and keeps the default style for invalid URLs", async () => {
    const sample = "pk.fixture.signature";
    vi.stubEnv("MAPBOX_PUBLIC_TOKEN", sample);
    vi.stubEnv("MAPBOX_STYLE_URL", "https://example.com/dynamic-style.json");
    const reply = submit();
    expect(reply.headers.get("x-request-id")).toBeTruthy();
    expect(reply.headers.get("cache-control")).toBe("public, max-age=300");
    await expect(reply.json()).resolves.toMatchObject({
      provider: "mapbox", enabled: true, publicToken: sample,
      styleUrl: "mapbox://styles/mapbox/light-v11", attribution: true,
    });
  });

  it("uses the placeholder for missing or secret tokens", async () => {
    await expect(submit().json()).resolves.toMatchObject({
      provider: "placeholder", enabled: false, publicToken: null, reason: "no_token",
    });
    vi.stubEnv("MAPBOX_PUBLIC_TOKEN", "sk.fixture.signature");
    await expect(submit().json()).resolves.toMatchObject({
      provider: "placeholder", enabled: false, publicToken: null, reason: "no_token",
    });
  });

  it("honors the disabled state with a token and rejects methods other than GET", async () => {
    vi.stubEnv("MAPBOX_PUBLIC_TOKEN", "pk.fixture.signature");
    vi.stubEnv("MAP_PROVIDER", "placeholder");
    await expect(submit().json()).resolves.toMatchObject({
      provider: "placeholder", enabled: false, publicToken: null, reason: "config_disabled",
    });
    expect(submit("POST").status).toBe(405);
  });

  it("keeps map coordinates in longitude/latitude order and separates days", () => {
    const item = { name: "Place", start: "09:00", durationMin: 45, transport: "walk" };
    const result = itineraryMapData([
      { label: "Day 1", items: [{ ...item, poiId: "p-01" }, { ...item, poiId: "p-04" }] },
      { label: "Day 2", items: [{ ...item, poiId: "missing" }, { ...item, poiId: "p-03" }] },
    ], "zh");

    expect(result.markers).toHaveLength(3);
    expect(result.markers[0]).toMatchObject({ title: "故宫", day: 1, order: 1, lng: 116.397, lat: 39.916 });
    expect(result.markers[2]).toMatchObject({ day: 2, order: 2 });
    expect(result.routes).toEqual([{ day: 1, coordinates: [[116.397, 39.916], [116.397, 39.925]] }]);
  });
});
