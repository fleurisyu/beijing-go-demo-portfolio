import { isRecord, readPlanShape } from "./ai/planShape";
import { isBudgetRange, isGroupSize } from "./ai/preferences";
import { poiById } from "./aiPlan";
import type { AiPlan, AiPlanDay, Guide } from "@/types";
import type { AiPlanCustomPreferences } from "./ai/types";

export interface GuideTrip extends AiPlanCustomPreferences {
  days: AiPlanDay[];
}

export function tripForGuide(plan: AiPlan, custom: AiPlanCustomPreferences): GuideTrip {
  const groupSize = custom.groupSize ?? (plan.input.group === "solo" ? 1 : plan.input.group === "couple" ? 2 : undefined);
  return {
    ...custom, days: plan.days,
    ...(groupSize !== undefined ? { groupSize } : {}),
  };
}

export function tripFromState(state: unknown): GuideTrip | undefined {
  if (!isRecord(state)) return;
  const trip = state["guideTrip"];
  if (!isRecord(trip) || !Array.isArray(trip["days"]) || trip["days"].length < 1 || trip["days"].length > 3) return;
  const plan = readPlanShape({ days: trip["days"], rationale: "Attached itinerary" }, trip["days"].length, 1);
  if (!plan) return;
  return {
    days: plan.days,
    ...(isBudgetRange(trip["budgetRange"]) ? { budgetRange: trip["budgetRange"] } : {}),
    ...(isGroupSize(trip["groupSize"]) ? { groupSize: trip["groupSize"] } : {}),
    ...(typeof trip["wish"] === "string" ? { wish: trip["wish"] } : {}),
  };
}

export function coveredStops(guide: Guide, trip: GuideTrip): number {
  const places = new Set(trip.days.flatMap((day) => day.items.map((item) => item.poiId)));
  return [...places].filter((id) => guide.service_regions.includes(poiById.get(id)?.location.region ?? "")).length;
}
