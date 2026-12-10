import type { AiPlan, AiPlanDay, AiPlanInput, Destination, DestinationSpread } from "../../types";

const kinds = ["education", "culture", "dining", "park", "place"] as const;

export function inBeijing(lng: unknown, lat: unknown): boolean {
  return typeof lng === "number" && lng >= 115.4 && lng <= 117.55
    && typeof lat === "number" && lat >= 39.4 && lat <= 41.1;
}

export function readDestination(value: unknown): Destination | undefined {
  if (!value || typeof value !== "object") return;
  const { id, name, address, kind, lng, lat, amap } = value as Partial<Destination>;
  if (typeof id !== "string" || !/^(?:amap-[a-z\d]{5,25}|p-\d+)$/i.test(id)
    || typeof name !== "string" || !name.trim() || name.length > 120
    || typeof address !== "string" || address.length > 160 || !kind || !kinds.includes(kind)
    || typeof lng !== "number" || typeof lat !== "number" || !inBeijing(lng, lat)
    || (amap !== undefined && (!Array.isArray(amap) || amap.length !== 2 || !inBeijing(...amap)))) return;
  return { id, name: name.trim(), address, kind, lng, lat, ...(amap ? { amap } : {}) };
}

type Point = Pick<Destination, "lng" | "lat">;
export function distanceKm(a: Point, b: Point) {
  // Local equirectangular approximation for Beijing, not road or transit mileage.
  return Math.hypot((a.lng - b.lng) * 111.2 * Math.cos((a.lat + b.lat) * Math.PI / 360), (a.lat - b.lat) * 111.2);
}

// At most nine selected stops. Keep input order on equal-length routes.
export function orderByDistance(stops: Destination[], origin?: Point): Destination[] {
  if (stops.length < 2 || stops.length > 9) return stops;
  const edges = stops.map(a => stops.map(b => distanceKm(a, b)));
  const initial = stops.map(b => origin ? distanceKm(origin, b) : 0);
  let bestCost = Infinity;
  let best: number[] = [];
  const path: number[] = [];
  function visit(mask: number, cost: number) {
    if (cost >= bestCost - 0.000001) return;
    if (path.length === stops.length) { bestCost = cost; best = [...path]; return; }
    const previous = path.at(-1);
    for (let i = 0; i < stops.length; i++) {
      if (mask & (1 << i)) continue;
      path.push(i);
      visit(mask | (1 << i), cost + (previous === undefined ? initial[i]! : edges[previous]![i]!));
      path.pop();
    }
  }
  visit(0, 0);
  return best.map(i => stops[i]!);
}

// A destination can span several days. By default each stop is scheduled once and
// trailing days stay free; "split" keeps the earlier deep-dive behaviour.
export function destinationDays(stops: Destination[], days: number, spread: DestinationSpread = "once"): Destination[][] {
  if (spread === "split") {
    return Array.from({ length: days }, (_, index) => {
      const start = Math.floor(index * stops.length / days);
      const end = Math.max(start + 1, Math.floor((index + 1) * stops.length / days));
      return stops.slice(start, end);
    });
  }
  const activeDays = Math.min(days, stops.length);
  return Array.from({ length: days }, (_, index) => {
    if (index >= activeDays) return [];
    const base = Math.floor(stops.length / activeDays);
    const extra = stops.length % activeDays;
    const start = index * base + Math.min(index, extra);
    const size = base + (index < extra ? 1 : 0);
    return stops.slice(start, start + size);
  });
}

export function itineraryMatchesDestinations(days: AiPlanDay[], stops: Destination[], spread: DestinationSpread = "once"): boolean {
  return destinationDays(stops, days.length, spread).every((expected, i) =>
    days[i]?.items.length === expected.length && expected.every((stop, j) => days[i]?.items[j]?.poiId === stop.id));
}

const activityIdeas = {
  education: [
    ["从允许访客通行的区域开始，留一段时间观察校园建筑。", "Explore visitor-accessible grounds and look for distinctive campus architecture."],
    ["挑一栋有代表性的楼或一处公共空间，观察它平时怎么被使用。", "Pick a representative building or public space and look at how it is used."],
  ],
  culture: [
    ["挑一个感兴趣的主题细看，在现场介绍中找出一处相关细节。", "Choose one theme and use the on-site interpretation to explore it in detail."],
    ["先看整体布局，再选一个展陈或建筑细节多停留一会儿。", "Look at the overall layout, then spend extra time on one exhibit or architectural detail."],
  ],
  dining: [
    ["看看当日菜单，挑一道地方特色菜，留出点餐和用餐时间。", "Explore the menu and make time to try a regional specialty."],
    ["先观察本地人常点的菜，再选一份自己想尝试的。", "See what locals order, then choose one dish you want to try."],
  ],
  park: [
    ["挑一段绿荫步道慢走，在视野开阔处停下来休息。", "Follow a shaded path and stop for a break at an open viewpoint."],
    ["找一处安静角落坐一会儿，观察周围的植物和活动。", "Find a quiet corner, sit for a while and watch the plants and local activity."],
  ],
  place: [
    ["先看现场导览，选一小段步行路线，给最感兴趣的一处留足时间。", "Check the local wayfinding, then explore a short stretch on foot."],
    ["沿主要街道走一段，留意店铺、标识和街角的变化。", "Walk a stretch of the main street and notice shops, signs and street corners."],
  ],
} as const;

export function experienceHint(wish: string | undefined, locale: "en" | "zh"): string {
  const text = wish?.toLowerCase() ?? "";
  if (!text) return "";
  if (/摄影|拍照|建筑|photo|architect/.test(text)) {
    return locale === "zh" ? "留意建筑与公共空间，找适合拍照的角度，遵守现场规定。" : "Look for architecture and public spaces worth photographing, following site rules.";
  }
  if (/美食|小吃|吃|food|eat|snack/.test(text)) {
    return locale === "zh" ? "留意菜单或当地小吃，留一点时间尝一尝。" : "Look for menu highlights or local snacks and make time to try one.";
  }
  if (/展|博物馆|艺术|art|museum|exhibit/.test(text)) {
    return locale === "zh" ? "挑一个展陈或作品细看，留意现场介绍。" : "Pick one exhibit or work and use the on-site interpretation to look closer.";
  }
  if (/胡同|hutong|老城|old town/.test(text)) {
    return locale === "zh" ? "沿胡同步行一段，观察院落和街巷细节。" : "Walk a stretch of hutong and look at courtyard and street details.";
  }
  if (/自然|公园|树|nature|park|garden/.test(text)) {
    return locale === "zh" ? "找一段绿荫步道慢走，在开阔处休息。" : "Follow a shaded path and rest at an open viewpoint.";
  }
  if (/历史|history|古迹/.test(text)) {
    return locale === "zh" ? "先看现场介绍，找一处与历史相关的细节。" : "Start with the on-site interpretation and look for one historical detail.";
  }
  return "";
}

export function activityFor(kind: Destination["kind"], index: number, locale: "en" | "zh", wish?: string) {
  const ideas = activityIdeas[kind];
  const [cn, en] = ideas[index % ideas.length] ?? ideas[0];
  const hint = experienceHint(wish, locale);
  const base = locale === "zh" ? cn : en;
  return hint ? base + " " + hint : base;
}

export function scheduleLocalDay(
  group: Destination[], pace: AiPlanInput["pace"], locale: "en" | "zh", startMinute = 540, wish?: string,
) {
  let minute = startMinute;
  const items = group.map((stop, i) => {
    const previous = group[i - 1];
    const km = previous ? distanceKm(previous, stop) : 0;
    if (previous) minute += Math.ceil((km < 1.5 ? 5 + km * 16 : 15 + km * 2) / 5) * 5;
    const durationMin = kindDuration(stop.kind) + (pace === "relaxed" ? 20 : pace === "packed" ? -15 : 0);
    const arrival = minute;
    minute += durationMin;
    return { poiId: stop.id, name: stop.name, destination: stop, arrival, durationMin,
      transport: km < 1.5 ? "walk" : "transfer", activity: activityFor(stop.kind, i, locale, wish) };
  });
  // Long cross-city days may need an earlier departure to finish on the same day.
  const shift = Math.max(0, minute - 1439);
  return items.map(({ arrival, ...item }) => {
    const t = arrival - shift;
    return { ...item, start: String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0") };
  });
}

function kindDuration(kind: Destination["kind"]) {
  return kind === "education" ? 100 : kind === "culture" ? 120 : kind === "dining" ? 55
    : kind === "park" ? 75 : 60;
}

export function planSelectedDestinations(
  input: AiPlanInput, variant: number, stops: Destination[], locale: "en" | "zh" = "en",
  wish?: string, spread: DestinationSpread = "once",
): AiPlan {
  const timestamp = new Date();
  const zh = locale === "zh";
  const groups = destinationDays(stops, input.days, spread);
  const days = groups.map((group, i) => ({
    label: "Day " + (i + 1), items: scheduleLocalDay(group, input.pace, locale, 540, wish),
  }));
  const freeDay = groups.some((group) => group.length === 0);
  const rationale = zh
    ? (freeDay ? "按地点类型和旅行节奏估算停留时间，没有安排的天留作自由安排。" : "按地点类型和旅行节奏估算停留时间，站间预留交通时间。")
    : (freeDay ? "Visit lengths reflect place type and pace; days without a stop are left free." : "Visit lengths reflect place type and pace, with time allowed between stops.");
  return { input, days, variant, rationale, created_at: timestamp.toISOString(), plan_id: "plan-" + timestamp.getTime() };
}
