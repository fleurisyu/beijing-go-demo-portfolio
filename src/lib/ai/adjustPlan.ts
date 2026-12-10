import { poiById } from "../aiPlan";
import { activityFor, distanceKm } from "./destinations";
import type { AiPlan, AiPlanItem, Destination } from "../../types";

type Point = Pick<Destination, "lng" | "lat">;

function point(item: AiPlanItem): Point | undefined {
  return item.destination ?? poiById.get(item.poiId)?.location;
}

function kind(item: AiPlanItem): Destination["kind"] {
  if (item.destination) return item.destination.kind;
  const poi = poiById.get(item.poiId);
  if (!poi) return "place";
  if (poi.category === "restaurant") return "dining";
  if (poi.name_cn.includes("大学")) return "education";
  if (poi.tags.includes("Nature")) return "park";
  if (poi.tags.includes("History") || poi.tags.includes("Art")) return "culture";
  return "place";
}

function clock(minutes: number) {
  return String(Math.floor(minutes / 60)).padStart(2, "0") + ":" + String(minutes % 60).padStart(2, "0");
}

function minuteOf(start: string) {
  return Number(start.slice(0, 2)) * 60 + Number(start.slice(3));
}

function reschedule(items: AiPlanItem[], extraMinutes: number, updateTransport: boolean): AiPlanItem[] {
  let minute = items[0] ? minuteOf(items[0].start) : 540;
  let previous: AiPlanItem | undefined;
  return items.map((item) => {
    const from = previous ? point(previous) : undefined;
    const to = point(item);
    const km = from && to ? distanceKm(from, to) : undefined;
    if (previous) minute += km === undefined ? 15 : Math.ceil((km < 1.5 ? 5 + km * 16 : 15 + km * 2) / 5) * 5;
    const durationMin = Math.min(240, item.durationMin + extraMinutes);
    const start = clock(Math.min(minute, 1439));
    minute += durationMin;
    previous = item;
    return {
      ...item,
      start,
      durationMin,
      ...(updateTransport && km !== undefined ? { transport: km < 1.5 ? "walk" : "transfer" } : {}),
    };
  });
}

function orderByWalk(items: AiPlanItem[]): AiPlanItem[] {
  if (items.length < 2) return items;
  const points = items.map(point);
  if (points.filter(Boolean).length < 2) return items;
  const remaining = items.map((item, index) => ({ item, index }));
  const first = remaining.shift();
  if (!first) return items;
  const ordered: AiPlanItem[] = [first.item];
  let current = first;
  while (remaining.length) {
    const from = points[current.index];
    let best = 0;
    let bestKm = Infinity;
    remaining.forEach((candidate, index) => {
      const to = points[candidate.index];
      if (!from || !to) return;
      const km = distanceKm(from, to);
      if (km < bestKm) {
        bestKm = km;
        best = index;
      }
    });
    if (!Number.isFinite(bestKm)) {
      ordered.push(...remaining.splice(0).map(({ item }) => item));
      break;
    }
    const next = remaining.splice(best, 1)[0];
    if (!next) break;
    ordered.push(next.item);
    current = next;
  }
  return ordered;
}

export function adjustPlan(plan: AiPlan, kindOfChange: "less_walking" | "slower", locale: "en" | "zh"): AiPlan {
  const zh = locale === "zh";
  const days = plan.days.map((day) => {
    const items = kindOfChange === "less_walking" ? orderByWalk(day.items) : day.items;
    return { ...day, items: reschedule(items, kindOfChange === "slower" ? 20 : 0, kindOfChange === "less_walking") };
  });
  const note = kindOfChange === "less_walking"
    ? (zh ? "已按减少步行的顺序重排，并按站间距离重新计算时间。" : "Reordered to reduce walking and recalculated times from stop distances.")
    : (zh ? "已放慢节奏，每站多留 20 分钟并顺延后续时间。" : "Slowed the pace with 20 extra minutes per stop and shifted later times.");
  return { ...plan, days, variant: plan.variant + 1, rationale: plan.rationale + " " + note };
}

export function rotateActivities(plan: AiPlan, locale: "en" | "zh"): AiPlan {
  const offset = plan.variant + 1;
  const days = plan.days.map((day, dayIndex) => ({
    ...day,
    items: day.items.map((item, index) => ({
      ...item,
      activity: activityFor(kind(item), offset + dayIndex + index, locale),
    })),
  }));
  return { ...plan, days, variant: offset };
}
