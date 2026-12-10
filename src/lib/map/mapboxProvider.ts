import type { Map as MapboxMap, Marker as MapboxMarker } from "mapbox-gl";
import { mapDayColor } from "./itinerary";
import type { MapFallbackReason, MapInitResult, MapMarker, MapProviderAdapter } from "./types";

type MapboxSdk = typeof import("mapbox-gl").default;
const sourceId = "beijing-itinerary";
const lineId = "beijing-itinerary-line";

function failure(reason: MapFallbackReason): MapInitResult {
  return { ok: false, provider: "placeholder", reason };
}

function isAccessError(event: unknown): boolean {
  if (!event || typeof event !== "object" || !("error" in event)) return false;
  const error = event.error;
  return !!error && typeof error === "object" && "status" in error
    && (error.status === 401 || error.status === 403);
}

export function createMapboxProvider(onUnavailable: (reason: MapFallbackReason) => void): MapProviderAdapter {
  let sdk: MapboxSdk | undefined;
  let map: MapboxMap | undefined;
  let markerViews: MapboxMarker[] = [];
  let activeMarkers: MapMarker[] = [];
  let resizeObserver: ResizeObserver | undefined;
  let cancelInitialization: (() => void) | undefined;
  let destroyed = false;

  const adapter: MapProviderAdapter = {
    name: "mapbox",

    async init(config, container) {
      if (!config.publicToken) return failure("no_token");
      try {
        const [module] = await Promise.all([
          import("mapbox-gl"),
          import("mapbox-gl/mapbox-gl.css"),
        ]);
        sdk = module.default;
      } catch {
        return failure("sdk_load_failed");
      }
      if (destroyed) return failure("sdk_load_failed");
      if (!sdk.supported()) return failure("webgl_unsupported");

      try {
        const instance = new sdk.Map({
          container,
          style: config.styleUrl,
          accessToken: config.publicToken,
          center: [116.4, 39.93],
          zoom: 10.8,
          maxZoom: 18,
          cooperativeGestures: true,
          dragRotate: false,
          touchPitch: false,
          attributionControl: true,
          performanceMetricsCollection: false,
        });
        map = instance;

        const initialized = await new Promise<MapInitResult>((resolve) => {
          function finish(result: MapInitResult) {
            window.clearTimeout(timer);
            instance.off("load", ready);
            instance.off("error", failStyle);
            instance.off("webglcontextlost", failWebgl);
            cancelInitialization = undefined;
            resolve(result);
          }
          function ready() {
            finish({ ok: true, provider: "mapbox" });
          }
          function failStyle(event: unknown) {
            if (isAccessError(event) || !instance.isStyleLoaded()) finish(failure("style_load_failed"));
          }
          function failWebgl() {
            finish(failure("webgl_unsupported"));
          }
          const timer = window.setTimeout(() => finish(failure("style_load_failed")), 10_000);
          cancelInitialization = () => finish(failure("sdk_load_failed"));
          instance.on("load", ready);
          instance.on("error", failStyle);
          instance.on("webglcontextlost", failWebgl);
        });

        if (destroyed || !initialized.ok) {
          adapter.destroy();
          return initialized;
        }

        instance.addControl(new sdk.NavigationControl({ showCompass: false }), "top-right");
        instance.on("error", (event) => {
          if (isAccessError(event)) onUnavailable("style_load_failed");
        });
        instance.on("webglcontextlost", () => onUnavailable("webgl_unsupported"));
        if (typeof ResizeObserver !== "undefined") {
          resizeObserver = new ResizeObserver(() => { if (map === instance) instance.resize(); });
          resizeObserver.observe(container);
        }
        return initialized;
      } catch {
        adapter.destroy();
        return failure("style_load_failed");
      }
    },

    render(markers, routes) {
      if (!map || !sdk) return;
      const instance = map;
      markerViews.forEach((marker) => marker.remove());
      markerViews = [];
      activeMarkers = markers;
      if (instance.getLayer(lineId)) instance.removeLayer(lineId);
      if (instance.getSource(sourceId)) instance.removeSource(sourceId);

      if (routes.length) {
        instance.addSource(sourceId, {
          type: "geojson",
          data: {
            type: "FeatureCollection",
            features: routes.map((route) => ({
              type: "Feature",
              properties: { color: mapDayColor(route.day) },
              geometry: { type: "LineString", coordinates: route.coordinates },
            })),
          },
        });
        instance.addLayer({
          id: lineId,
          source: sourceId,
          type: "line",
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": ["get", "color"], "line-width": 3, "line-opacity": 0.88 },
        });
      }

      for (const marker of markers) {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "phase2-map-point";
        button.setAttribute("role", "button");
        button.style.setProperty("--point-color", mapDayColor(marker.day));
        button.setAttribute("aria-label", marker.title);
        const badge = document.createElement("span");
        badge.textContent = String(marker.order);
        button.append(badge);
        const popup = new sdk.Popup({ offset: 18, maxWidth: "220px" }).setText(marker.title);
        markerViews.push(new sdk.Marker({ element: button, anchor: "center" })
          .setLngLat([marker.lng, marker.lat])
          .setPopup(popup)
          .addTo(instance));
      }
    },

    fitBounds() {
      if (!map || !sdk || !activeMarkers.length) return;
      const bounds = new sdk.LngLatBounds();
      activeMarkers.forEach(({ lng, lat }) => bounds.extend([lng, lat]));
      map.fitBounds(bounds, { padding: 44, maxZoom: 14, duration: 0 });
    },

    destroy() {
      destroyed = true;
      cancelInitialization?.();
      resizeObserver?.disconnect();
      resizeObserver = undefined;
      markerViews.forEach((marker) => marker.remove());
      markerViews = [];
      activeMarkers = [];
      const instance = map;
      map = undefined;
      instance?.remove();
    },
  };

  return adapter;
}
