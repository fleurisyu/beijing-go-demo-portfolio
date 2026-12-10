type DiscoveryTour = {
  groups: ("solo" | "couple" | "family" | "smallGroup")[];
  groupSize: string;
  budget: "low" | "medium" | "high";
  budgetRange: [number, number];
  walking: "easyWalk" | "moderateWalk";
};

const tourDetails: Record<string, DiscoveryTour> = {
  "t-01": { groups: ["solo", "couple", "smallGroup"], groupSize: "1–6", budget: "medium", budgetRange: [120, 220], walking: "moderateWalk" },
  "t-02": { groups: ["solo", "couple", "family"], groupSize: "1–4", budget: "low", budgetRange: [60, 100], walking: "easyWalk" },
  "t-03": { groups: ["couple", "family", "smallGroup"], groupSize: "2–6", budget: "high", budgetRange: [260, 420], walking: "moderateWalk" },
  "t-04": { groups: ["solo", "couple", "smallGroup"], groupSize: "1–6", budget: "medium", budgetRange: [150, 240], walking: "moderateWalk" },
  "t-05": { groups: ["couple", "family", "smallGroup"], groupSize: "2–6", budget: "high", budgetRange: [250, 380], walking: "easyWalk" },
  "t-06": { groups: ["solo", "couple"], groupSize: "1–2", budget: "low", budgetRange: [70, 110], walking: "easyWalk" },
};

export function tourInfo(tourId: string) {
  return tourDetails[tourId];
}

export const guidesServiceItems = [
  "guidedVisit", "routePlanning", "interpretation", "shoppingSupport",
];

export function sampleDate(daysFromToday: number) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() + daysFromToday);
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}
