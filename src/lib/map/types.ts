export type MapProvider = "amap" | "mapbox" | "placeholder";

export type MapFallbackReason =
  | "no_token"
  | "config_disabled"
  | "sdk_load_failed"
  | "webgl_unsupported"
  | "style_load_failed"
  | "no_coordinates";

export interface MapConfig {
  provider: MapProvider;
  enabled: boolean;
  publicToken: string | null;
  styleUrl: string;
  attribution: true;
  reason?: MapFallbackReason;
}

export interface MapMarker {
  amap?: [number, number];
  id: string;
  lng: number;
  lat: number;
  title: string;
  day: number;
  order: number;
}

export interface MapRouteSegment {
  day: number;
  coordinates: [number, number][];
}

export interface MapViewState {
  center: [number, number];
  zoom: number;
}

export interface MapInitResult {
  ok: boolean;
  provider: MapProvider;
  reason?: MapFallbackReason;
}

export interface MapProviderAdapter {
  readonly name: MapProvider;
  init(config: MapConfig, container: HTMLElement): Promise<MapInitResult>;
  render(markers: MapMarker[], routes: MapRouteSegment[]): void | Promise<void>;
  fitBounds(): void;
  destroy(): void;
}
