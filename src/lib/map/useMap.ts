import { useEffect, useRef, useState } from "react";
import { isRecord } from "../ai/planShape";
import { createAmapProvider } from "./amapProvider";
import { createMapboxProvider } from "./mapboxProvider";
import type { MapConfig, MapFallbackReason, MapMarker, MapProviderAdapter, MapRouteSegment } from "./types";

type MapStatus =
  | { kind: "loading" }
  | { kind: "ready" }
  | { kind: "fallback"; reason: MapFallbackReason };

function liveMapConfig(value: unknown): MapConfig | null {
  if (!isRecord(value)) return null;
  const { provider, enabled, publicToken, styleUrl, attribution } = value;
  if (enabled !== true || attribution !== true || typeof publicToken !== "string" || typeof styleUrl !== "string") return null;
  if (provider === "amap") {
    if (!/^[A-Za-z0-9_-]{16,128}$/.test(publicToken) || styleUrl !== "amap://styles/normal") return null;
  } else if (provider !== "mapbox" || !/^pk\.[\w-]+\.[\w-]+$/.test(publicToken)
    || !/^mapbox:\/\/styles\/[\w-]+\/[\w-]+(?:\/draft)?$/.test(styleUrl)) return null;
  return { provider, enabled, publicToken, styleUrl, attribution };
}

export function useMap(active: boolean, markers: MapMarker[], routes: MapRouteSegment[]) {
  const container = useRef<HTMLDivElement>(null);
  const adapter = useRef<MapProviderAdapter | null>(null);
  const [view, setView] = useState<MapStatus>({ kind: "loading" });
  const [attempt, setAttempt] = useState(0);
  const [points, setPoints] = useState<"loading" | "ready" | "unavailable">("loading");
  const [pointAttempt, setPointAttempt] = useState(0);
  const hasCoordinates = markers.length > 0;

  useEffect(() => {
    const element = container.current;
    if (!active || !hasCoordinates || !element) return;

    setView({ kind: "loading" });
    const request = new AbortController();
    let current: MapProviderAdapter | undefined;
    let live = true;

    function fallback(reason: MapFallbackReason) {
      if (!live) return;
      current?.destroy();
      if (adapter.current === current) adapter.current = null;
      setView({ kind: "fallback", reason });
    }

    async function loadMap(host: HTMLDivElement) {
      try {
        const response = await fetch("/api/map-config", {
          cache: "no-store",
          signal: AbortSignal.any([request.signal, AbortSignal.timeout(7_000)]),
          headers: { accept: "application/json" },
        });
        if (!response.ok) {
          fallback("style_load_failed");
          return;
        }
        const body: unknown = await response.json();
        if (!live) return;
        const config = liveMapConfig(body);
        if (!config) {
          fallback(isRecord(body) && body["reason"] === "config_disabled" ? "config_disabled" : "no_token");
          return;
        }
        current = config.provider === "amap" ? createAmapProvider() : createMapboxProvider(fallback);
        const initialized = await current.init(config, host);
        if (!live) return;
        if (!initialized.ok) {
          fallback(initialized.reason ?? "sdk_load_failed");
          return;
        }
        adapter.current = current;
        setView({ kind: "ready" });
      } catch {
        fallback("style_load_failed");
      }
    }

    void loadMap(element);
    return () => {
      live = false;
      request.abort();
      current?.destroy();
      if (adapter.current === current) adapter.current = null;
    };
  }, [active, attempt, hasCoordinates]);

  useEffect(() => {
    const current = adapter.current;
    if (!current || view.kind !== "ready") return;
    let live = true;
    setPoints("loading");

    async function draw(activeAdapter: MapProviderAdapter) {
      try {
        await activeAdapter.render(markers, routes);
        if (live && adapter.current === activeAdapter) {
          activeAdapter.fitBounds();
          setPoints("ready");
        }
      } catch {
        if (!live || adapter.current !== activeAdapter) return;
        setPoints("unavailable");
      }
    }

    void draw(current);
    return () => { live = false; };
  }, [markers, routes, view.kind, pointAttempt]);

  function retry() {
    setView({ kind: "loading" });
    setAttempt((previous) => previous + 1);
  }

  function retryPoints() {
    setPointAttempt((previous) => previous + 1);
  }

  return { container, view, retry, points, retryPoints };
}
