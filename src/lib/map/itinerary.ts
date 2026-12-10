import type { AiPlanDay, Destination } from "../../types";
import { poiById } from "../aiPlan";
import type { MapMarker, MapRouteSegment } from "./types";

export interface ItineraryMapData {
  markers: MapMarker[];
  routes: MapRouteSegment[];
}

const dayColors = ["#2f5d50", "#a54a10", "#2a5085"];

export function mapDayColor(day: number) {
  return dayColors[(day - 1) % dayColors.length] ?? "#2f5d50";
}

export function itineraryMapData(days: readonly AiPlanDay[], locale: "en" | "zh", origin?: Destination): ItineraryMapData {
  const markers: MapMarker[] = [];
  const routes: MapRouteSegment[] = [];
  if (origin) {
    markers.push({ id: "origin", order: 0, day: 0, title: (locale === "zh" ? "起点 · " : "Start · ") + origin.name,
      lng: origin.lng, lat: origin.lat, ...(origin.amap ? { amap: origin.amap } : {}) });
  }
  days.forEach(({ items }, dayIndex) => {
    const day = dayIndex + 1;
    const coordinates: MapRouteSegment["coordinates"] = [];
    if (origin && items.length) coordinates.push([origin.lng, origin.lat]);
    items.forEach((item, stopIndex) => {
      const poi = poiById.get(item.poiId);
      const location = item.destination ?? poi?.location;
      if (!location || !Number.isFinite(location.lng) || !Number.isFinite(location.lat)
        || Math.abs(location.lng) > 180 || Math.abs(location.lat) > 85) {
        return;
      }
      const order = stopIndex + 1;
      coordinates.push([location.lng, location.lat]);
      markers.push({
        id: day + "-" + order + "-" + item.poiId,
        lng: location.lng,
        lat: location.lat,
        ...(item.destination?.amap ? { amap: item.destination.amap } : {}),
        title: locale === "zh" && poi ? poi.name_cn : item.name,
        day,
        order,
      });
    });
    if (coordinates.length > 1) routes.push({ day, coordinates });
  });
  return { markers, routes };
}
