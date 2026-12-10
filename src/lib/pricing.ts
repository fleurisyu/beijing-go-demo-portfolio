import type { Guide, Order } from "@/types";

export const durations = ["two_hours", "half_day", "one_day"] as const;
export type ServiceDuration = (typeof durations)[number];

export const serviceHours: Record<ServiceDuration, number> = {
  two_hours: 2, half_day: 3, one_day: 6,
};
export const timeSlots = ["09:30", "13:30", "16:30"] as const;

export const demoPlans = {
  basic: { premium: 18, coverage: 50000 },
  plus: { premium: 35, coverage: 100000 },
};
export const maskedDocument = "P••••1234";

export function availableStarts(duration: ServiceDuration) {
  return duration === "one_day" ? timeSlots.slice(0, 1)
    : duration === "half_day" ? timeSlots.slice(0, 2) : timeSlots;
}

export function bookingPrice(guide: Guide, duration: ServiceDuration, plan: Order["insurancePlan"], travelers: number) {
  const amount_guide = duration === "one_day"
    ? guide.price_per_day ?? 0
    : (guide.price_per_hour ?? 0) * serviceHours[duration];
  const amount_insurance = plan === "none" ? 0 : demoPlans[plan].premium * travelers;
  return { amount_guide, amount_insurance, total_amount: amount_guide + amount_insurance };
}
