import { scheduleLocalDay } from "./ai/destinations";
import type { Destination, AiPlan, AiPlanInput, Specialty } from "@/types";
import { itineraryPlaces } from "./ai/catalog";
import { wishedPlaceIds } from "./ai/wishedPlaces";

export const specialties: Specialty[] = ["History", "Hutong", "Food", "Art", "Nature", "Nightlife"];
export const variants = 3;

const templates = {
  heritage: [
    { start: 570, shift: 0 },
    { start: 600, shift: 3 },
    { start: 540, shift: 7 },
  ],
  lifestyle: [
    { start: 600, shift: 0 },
    { start: 630, shift: 4 },
    { start: 570, shift: 8 },
  ],
};

const timings = {
  relaxed: { count: 2, visit: 85, break: 40 },
  balanced: { count: 3, visit: 65, break: 25 },
  packed: { count: 3, visit: 45, break: 15 },
};

const priceLevels = { low: "¥", medium: "¥¥", high: "¥¥¥" };

export const poiById = new Map(itineraryPlaces.map((poi) => [poi.poi_id, poi]));

function clock(minutes: number) {
  const hh = String(Math.floor(minutes / 60)).padStart(2, "0");
  const mm = String(minutes % 60).padStart(2, "0");
  return `${hh}:${mm}`;
}

export function buildAiPlan(input: AiPlanInput, variant: number, wish?: string, locale?: "zh" | "en"): AiPlan {
  const requested = input.interests.filter((interest) =>
    itineraryPlaces.some((poi) => poi.tags.includes(interest)),
  );
  const interests: Specialty[] = requested.length ? requested : ["History"];
  const usesHeritageTemplate = interests.some((interest) =>
    interest === "History" || interest === "Hutong" || interest === "Art",
  );
  const options = usesHeritageTemplate ? templates.heritage : templates.lifestyle;
  const template = options[variant % variants] ?? options[0];
  if (!template) throw new Error("Missing itinerary template.");

  const wishPriority = new Map(wishedPlaceIds(wish).map((id, index) => [id, index]));
  const places = itineraryPlaces
    .map((poi, index) => {
      const matches = interests.filter((interest) => poi.tags.includes(interest)).length;
      const score = (matches ? 20 + matches * 5 : 0)
        + (poi.price_level === priceLevels[input.budget] ? 2 : 0)
        + (input.group === "family" && poi.tags.includes("Nature") ? 1 : 0);
      return {
        poi, score, wishOrder: wishPriority.get(poi.poi_id) ?? itineraryPlaces.length,
        order: (index + template.shift) % itineraryPlaces.length,
      };
    })
    .sort((first, second) => first.wishOrder - second.wishOrder || second.score - first.score || first.order - second.order);

  if (places.length === 0) throw new Error("No itinerary locations.");

  const timing = timings[input.pace];
  const days = Array.from({ length: input.days }, (_, day) => {
    const start = template.start + (interests.includes("Nightlife") ? 360 : 0);
    const selected = places.slice(day * timing.count, (day + 1) * timing.count);
    if (locale) {
      const stops: Destination[] = selected.map(({ poi }) => ({
        id: poi.poi_id, name: locale === "zh" ? poi.name_cn : poi.name_en, address: poi.location.region,
        lng: poi.location.lng, lat: poi.location.lat,
        kind: poi.category === "restaurant" ? "dining" : poi.name_cn.includes("大学") ? "education"
          : poi.tags.includes("Nature") ? "park" : poi.tags.includes("History") || poi.tags.includes("Art") ? "culture" : "place",
      }));
      return { label: "Day " + (day + 1), items: scheduleLocalDay(stops, input.pace, locale, start) };
    }
    const items = selected.map(({ poi }, index) => ({
      poiId: poi.poi_id,
      name: poi.name_en,
      start: clock(start + index * (timing.visit + timing.break)),
      durationMin: timing.visit,
      transport: index === 0 ? "walk" : "metro",
    }));

    return { label: `Day ${day + 1}`, items };
  });

  const created = new Date();
  return {
    plan_id: `plan-${created.getTime()}`,
    input,
    days,
    rationale: requested.length ? "Matched selected interests." : "General History template.",
    variant,
    created_at: created.toISOString(),
  };
}
