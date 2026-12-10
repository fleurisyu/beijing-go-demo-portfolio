import type { AiPlanDay, AiPlanItem } from "../../types";
import { readDestination } from "./destinations";

export function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === "object" && !Array.isArray(value);
}

function readItem(value: unknown): AiPlanItem | null {
  if (!isRecord(value)) return null;
  const { poiId, name, start, durationMin, transport } = value;
  if (typeof poiId !== "string" || !/^[\w-]{1,64}$/.test(poiId)
    || typeof name !== "string" || !name.trim() || name.length > 120
    || typeof start !== "string" || !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(start)
    || typeof durationMin !== "number" || !Number.isInteger(durationMin) || durationMin < 30 || durationMin > 240
    || typeof transport !== "string" || !transport.trim() || transport.length > 40) return null;
  const activity = value["activity"];
  if (activity !== undefined && (typeof activity !== "string" || !activity.trim() || activity.length > 200)) return null;
  const destination = readDestination(value["destination"]);
  if (value["destination"] !== undefined && (!destination || destination.id !== poiId)) return null;
  return { poiId, name: destination?.name ?? name.trim(), start, durationMin, transport: transport.trim(),
    ...(typeof activity === "string" ? { activity: activity.trim() } : {}),
    ...(destination ? { destination } : {}) };
}

export function readPlanShape(value: unknown, dayCount: number, minimumStops = 2): { days: AiPlanDay[]; rationale: string } | null {
  if (!isRecord(value)) return null;
  const { days, rationale } = value;
  if (!Array.isArray(days) || days.length !== dayCount || typeof rationale !== "string"
    || !rationale.trim() || rationale.length > 400) return null;
  const validated: AiPlanDay[] = [];
  for (const day of days as unknown[]) {
    if (!isRecord(day) || !Array.isArray(day["items"])
      || day["items"].length < minimumStops || day["items"].length > 3) return null;
    const items: AiPlanItem[] = [];
    for (const rawItem of day["items"] as unknown[]) {
      const item = readItem(rawItem);
      if (!item || items.some((existing) => existing.poiId === item.poiId || existing.start >= item.start)) return null;
      items.push(item);
    }
    validated.push({ label: "Day " + (validated.length + 1), items });
  }
  return { days: validated, rationale: rationale.trim() };
}
