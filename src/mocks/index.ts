import type { Guide, Specialty, TourRoute } from "@/types";
import { guidesServiceItems, sampleDate, tourInfo } from "./discovery";
import { seedReviews } from "./orders";

const createdAt = "2026-11-22T00:00:00Z";

interface GuideSeed {
  guide_id: string;
  nickname: string;
  languages: Guide["languages"];
  specialties: Specialty[];
  service_regions: string[];
  price_per_hour: number;
}

const guideSeeds: GuideSeed[] = [
  { guide_id: "g-01", nickname: "Lina", languages: [{ code: "en", level: "Fluent" }], specialties: ["History", "Hutong"], service_regions: ["Dongcheng", "Xicheng"], price_per_hour: 120 },
  { guide_id: "g-02", nickname: "Alex", languages: [{ code: "en", level: "Fluent" }], specialties: ["Food", "Hutong"], service_regions: ["Xicheng"], price_per_hour: 110 },
  { guide_id: "g-03", nickname: "Maya", languages: [{ code: "en", level: "Fluent" }], specialties: ["Art", "History"], service_regions: ["Chaoyang", "Dongcheng"], price_per_hour: 130 },
  { guide_id: "g-04", nickname: "Sam", languages: [{ code: "en", level: "Fluent" }], specialties: ["Nature", "Nightlife"], service_regions: ["Haidian", "Chaoyang"], price_per_hour: 115 },
  { guide_id: "g-05", nickname: "Haru", languages: [{ code: "ja", level: "Fluent" }], specialties: ["Nature", "History"], service_regions: ["Haidian"], price_per_hour: 120 },
  { guide_id: "g-06", nickname: "Yuki", languages: [{ code: "ja", level: "Fluent" }], specialties: ["Art", "Food"], service_regions: ["Chaoyang", "Xicheng"], price_per_hour: 115 },
  { guide_id: "g-07", nickname: "Min", languages: [{ code: "ko", level: "Fluent" }], specialties: ["Food", "Nightlife"], service_regions: ["Dongcheng"], price_per_hour: 125 },
  { guide_id: "g-08", nickname: "Jin", languages: [{ code: "ko", level: "Fluent" }], specialties: ["Hutong", "History"], service_regions: ["Xicheng"], price_per_hour: 120 },
];

export const guides: Guide[] = guideSeeds.map((guide, index): Guide => {
  const reviews = seedReviews.filter((review) => review.to_id === guide.guide_id);
  const ratings = reviews.length
    ? { rating: reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length }
    : {};
  const offset = index % 3;
  return {
    ...guide,
    ...ratings,
    real_name: "Demo Guide",
    avatar: "/images/guide.svg",
    gender: "prefer_not_to_say",
    birth_date: "2000-01-01",
    university: "Example University",
    major: "Travel Studies",
    grade: "Year 3",
    price_per_day: guide.price_per_hour * 6,
    intro: "Fictional profile for the course demo.",
    availability: [sampleDate(2 + offset), sampleDate(5 + offset), sampleDate(8 + offset)],
    service_items: [...guidesServiceItems],
    review_count: reviews.length,
    audit_status: guide.guide_id === "g-08" ? "disabled" : "approved",
    created_at: createdAt,
  };
});

interface TourSeed {
  tour_id: string;
  title_en: string;
  title_cn: string;
  theme: Specialty;
  duration: TourRoute["duration"];
  stops: string[];
}

const tourSeeds: TourSeed[] = [
  { tour_id: "t-01", title_en: "Along the Imperial Axis", title_cn: "寻访古都中轴线", theme: "History", duration: "half_day", stops: ["p-01", "p-04"] },
  { tour_id: "t-02", title_en: "Hutongs by the Lake", title_cn: "湖畔胡同步行记", theme: "Hutong", duration: "half_day", stops: ["p-05", "p-07"] },
  { tour_id: "t-03", title_en: "Old Beijing in Three Bites", title_cn: "三站尝遍老北京", theme: "Food", duration: "one_day", stops: ["p-07", "p-08", "p-09"] },
  { tour_id: "t-04", title_en: "Studios, Ink and Collectibles", title_cn: "艺廊、墨香与旧物", theme: "Art", duration: "one_day", stops: ["p-10", "p-11", "p-12"] },
  { tour_id: "t-05", title_en: "Beijing’s Gardens and Lakes", title_cn: "京城园林与湖景", theme: "Nature", duration: "one_day", stops: ["p-03", "p-05", "p-06"] },
  { tour_id: "t-06", title_en: "Beijing After Dusk", title_cn: "入夜后的北京", theme: "Nightlife", duration: "half_day", stops: ["p-05", "p-09"] },
];

export const tours: TourRoute[] = tourSeeds.map(({ stops, ...tour }): TourRoute => {
  const detail = tourInfo(tour.tour_id);
  return {
    ...tour,
    ...(detail ? {
      group_size: detail.groupSize,
      budget_range: detail.budgetRange.map((amount) => `¥${amount}`).join("–"),
      walking_level: detail.walking,
    } : {}),
    cover: "/images/tour.svg",
    status: "online",
    itinerary: stops.map((poi_id, index) => ({
      order: index + 1,
      time_slot: ["09:30", "11:00", "13:30"][index] ?? "15:00",
      poi_id,
      duration_min: 60,
      transport: index === 0 ? "walk" : "metro",
      note: "Sample stop.",
    })),
  };
});
