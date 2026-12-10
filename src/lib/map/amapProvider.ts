import { isRecord } from "../ai/planShape";
import { mapDayColor } from "./itinerary";
import type { MapFallbackReason, MapInitResult, MapProviderAdapter } from "./types";

type Point = [number, number];
type Overlay = object;
type OverlayEvents = { on(event: string, handler: () => void): void; off(event: string, handler: () => void): void };

interface AmapMap extends OverlayEvents {
  add(overlays: Overlay[]): void;
  remove(overlays: Overlay[]): void;
  setFitView(overlays: Overlay[], immediately?: boolean, padding?: number[], maxZoom?: number): void;
  destroy(): void;
}

interface AmapPopup {
  setContent(content: HTMLElement): void;
  open(map: AmapMap, point: Point): void;
  close(): void;
}

interface AmapSdk {
  Map: new (container: HTMLElement, options: {
    viewMode: "2D"; mapStyle: string; center: Point; zoom: number; resizeEnable: boolean; scrollWheel: boolean;
  }) => AmapMap;
  Marker: new (options: { position: Point; content: HTMLElement; anchor: "center" }) => Overlay;
  Polyline: new (options: { path: Point[]; strokeColor: string; strokeWeight: number; strokeOpacity: number }) => Overlay;
  InfoWindow: new (options: { offset: object; closeWhenClickMap: boolean }) => AmapPopup;
  Pixel: new (x: number, y: number) => object;
}

type AmapWindow = Window & {
  AMap?: AmapSdk;
  _AMapSecurityConfig?: { serviceHost: string };
};

let loading: { key: string; result: Promise<AmapSdk> } | undefined;

function loadSdk(key: string): Promise<AmapSdk> {
  if (loading) {
    if (loading.key !== key) return Promise.reject(new Error("AMAP_CONFIG_CHANGED"));
    return loading.result;
  }

  const browser = window as AmapWindow;
  browser._AMapSecurityConfig = { serviceHost: window.location.origin + "/_AMapService" };
  const url = new URL("https://webapi.amap.com/maps");
  url.searchParams.set("v", "2.0");
  url.searchParams.set("key", key);
  const result = new Promise<AmapSdk>((resolve, reject) => {
    const script = document.createElement("script");
    script.async = true;
    script.src = url.toString();
    function finish(ok: boolean) {
      window.clearTimeout(timer);
      script.onload = null;
      script.onerror = null;
      const sdk = browser.AMap;
      if (ok && typeof sdk?.Map === "function") {
        resolve(sdk);
        return;
      }
      script.remove();
      reject(new Error("AMAP_SDK_LOAD_FAILED"));
    }
    const timer = window.setTimeout(() => finish(false), 9_000);
    script.onload = () => finish(true);
    script.onerror = () => finish(false);
    document.head.append(script);
  }).catch((error: unknown) => {
    loading = undefined;
    throw error;
  });
  loading = { key, result };
  return result;
}

function readPoint(value: unknown): Point | null {
  if (!Array.isArray(value) || value.length !== 2) return null;
  const [lng, lat] = value;
  return typeof lng === "number" && Number.isFinite(lng) && typeof lat === "number" && Number.isFinite(lat)
    ? [lng, lat] : null;
}

async function convertPoints(points: Point[], signal: AbortSignal): Promise<Point[]> {
  const search = new URLSearchParams({ locations: points.map(pointKey).join(";") });
  const response = await fetch("/api/amap-coordinates?" + search, {
    headers: { accept: "application/json" },
    signal: AbortSignal.any([signal, AbortSignal.timeout(9_000)]),
  });
  if (!response.ok) throw new Error("AMAP_COORDINATES_FAILED");
  const result: unknown = await response.json();
  if (!isRecord(result) || !Array.isArray(result["coordinates"]) || result["coordinates"].length !== points.length) {
    throw new Error("AMAP_COORDINATES_INVALID");
  }
  const converted = result["coordinates"].map(readPoint);
  if (!converted.every((point) => point !== null)) throw new Error("AMAP_COORDINATES_INVALID");
  return converted;
}

function failure(reason: MapFallbackReason): MapInitResult {
  return { ok: false, provider: "placeholder", reason };
}

function pointKey([lng, lat]: Point) {
  return lng + "," + lat;
}

export function createAmapProvider(): MapProviderAdapter {
  let sdk: AmapSdk | undefined;
  let map: AmapMap | undefined;
  let popup: AmapPopup | undefined;
  let overlays: Overlay[] = [];
  let cancelInitialization: (() => void) | undefined;
  let destroyed = false;
  let rendering = 0;
  let conversion: AbortController | undefined;
  const converted = new Map<string, Point>();

  const adapter: MapProviderAdapter = {
    name: "amap",

    async init(config, container) {
      if (!config.publicToken) return failure("no_token");
      try {
        sdk = await loadSdk(config.publicToken);
      } catch {
        return failure("sdk_load_failed");
      }
      if (destroyed) return failure("sdk_load_failed");

      try {
        const instance = new sdk.Map(container, {
          viewMode: "2D", center: [116.403, 39.924], zoom: 10,
          mapStyle: config.styleUrl, resizeEnable: true, scrollWheel: false,
        });
        map = instance;
        const ready = await new Promise<MapInitResult>((resolve) => {
          function finish(result: MapInitResult) {
            window.clearTimeout(timer);
            instance.off("complete", complete);
            instance.off("error", error);
            cancelInitialization = undefined;
            resolve(result);
          }
          function complete() { finish({ ok: true, provider: "amap" }); }
          function error() { finish(failure("style_load_failed")); }
          const timer = window.setTimeout(error, 10_000);
          cancelInitialization = () => finish(failure("sdk_load_failed"));
          instance.on("complete", complete);
          instance.on("error", error);
        });
        if (destroyed || !ready.ok) {
          adapter.destroy();
          return ready;
        }
        popup = new sdk.InfoWindow({ offset: new sdk.Pixel(0, -18), closeWhenClickMap: true });
        return ready;
      } catch {
        adapter.destroy();
        return failure("style_load_failed");
      }
    },

    async render(markers, routes) {
      if (!sdk || !map || !popup) return;
      const library = sdk;
      const instance = map;
      const bubble = popup;
      const request = ++rendering;
      conversion?.abort();
      bubble.close();
      if (overlays.length) instance.remove(overlays);
      overlays = [];

      const points: Point[] = markers.map(({ lng, lat }) => [lng, lat]);
      for (const marker of markers) {
        if (marker.amap) converted.set(pointKey([marker.lng, marker.lat]), marker.amap);
      }
      const missing = [...new Map(points.map((point) => [pointKey(point), point])).values()]
        .filter((point) => !converted.has(pointKey(point)));
      if (missing.length) {
        const pending = new AbortController();
        conversion = pending;
        const next = await convertPoints(missing, pending.signal);
        if (destroyed || request !== rendering) return;
        missing.forEach((point, index) => {
          const position = next[index];
          if (position) converted.set(pointKey(point), position);
        });
      }
      if (destroyed || request !== rendering) return;

      for (const route of routes) {
        const path = route.coordinates.map((point) => converted.get(pointKey(point)))
          .filter((point) => point !== undefined);
        if (path.length > 1) {
          overlays.push(new library.Polyline({
            path, strokeColor: mapDayColor(route.day), strokeWeight: 4, strokeOpacity: 0.88,
          }));
        }
      }
      for (const marker of markers) {
        const point = converted.get(pointKey([marker.lng, marker.lat]));
        if (!point) continue;
        const button = document.createElement("button");
        button.type = "button";
        button.className = "phase2-map-point";
        button.style.setProperty("--point-color", mapDayColor(marker.day));
        button.setAttribute("aria-label", marker.title);
        const badge = document.createElement("span");
        badge.textContent = String(marker.order);
        button.append(badge);
        button.addEventListener("click", () => {
          const content = document.createElement("p");
          content.textContent = marker.title;
          bubble.setContent(content);
          bubble.open(instance, point);
        });
        overlays.push(new library.Marker({ position: point, content: button, anchor: "center" }));
      }
      instance.add(overlays);
    },

    fitBounds() {
      if (map && overlays.length) map.setFitView(overlays, true, [44, 44, 44, 44], 15);
    },

    destroy() {
      destroyed = true;
      rendering += 1;
      conversion?.abort();
      cancelInitialization?.();
      popup?.close();
      popup = undefined;
      const instance = map;
      map = undefined;
      overlays = [];
      converted.clear();
      instance?.destroy();
    },
  };

  return adapter;
}
