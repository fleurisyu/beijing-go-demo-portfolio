import { en } from "@/content/en";
import { zh } from "@/content/zh";
import type { Guide, Order } from "@/types";

export const guideLanguages = ["en", "ja", "ko"] as const;
export const guideSorts = ["recommended", "highestRating", "lowestPrice", "mostBooked"] as const;
export type GuideSort = (typeof guideSorts)[number];
export type GuideRate = "hour" | "day";

type GuideFilters = {
  query: string;
  languages: string[];
  specialties: string[];
  date: string;
  sort: GuideSort;
};

function reviewScore(guide: Guide) {
  return guide.rating ?? 0;
}

function bookings(guide: Guide, orders: Order[]) {
  return orders.filter((order) =>
    order.guide_id === guide.guide_id && (order.status === "confirmed" || order.status === "completed"),
  ).length;
}

export function guideRatePrice(guide: Guide, rate: GuideRate) {
  return rate === "day" ? guide.price_per_day : guide.price_per_hour;
}

export function matchesGuides(guides: Guide[], filter: GuideFilters, orders: Order[]) {
  const term = filter.query.toLowerCase();
  const matches = guides.filter((guide) => {
    if (guide.audit_status !== "approved") return false;
    if (filter.languages.length && !guide.languages.some(({ code }) => filter.languages.includes(code))) return false;
    if (filter.specialties.length && !guide.specialties.some((theme) => filter.specialties.includes(theme))) return false;
    if (filter.date && !guide.availability.includes(filter.date)) return false;
    if (!term) return true;

    const themes = guide.specialties.flatMap((theme) => {
      const key = theme as keyof typeof en;
      return [theme, en[key], zh[key]];
    });
    return [guide.nickname, ...themes].some((part) => part?.toLowerCase().includes(term));
  });

  if (filter.sort === "highestRating") return matches.sort((a, b) => reviewScore(b) - reviewScore(a));
  if (filter.sort === "lowestPrice") return matches.sort((a, b) =>
    (a.price_per_hour ?? Number.MAX_SAFE_INTEGER) - (b.price_per_hour ?? Number.MAX_SAFE_INTEGER),
  );
  if (filter.sort === "mostBooked") return matches.sort((a, b) => bookings(b, orders) - bookings(a, orders));
  return matches;
}

export function dateForGuide(guide: Guide, date: string | null) {
  return date && guide.availability.includes(date) ? date : "";
}
