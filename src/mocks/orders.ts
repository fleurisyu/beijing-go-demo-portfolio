import type { Order, Review } from "@/types";

export const seedOrders: Order[] = (["pending", "confirmed", "completed"] as const).map(
  (status, index): Order => ({
    order_id: `o-${1001 + index}`,
    guest_id: "guest-demo-01",
    guide_id: `g-0${index + 1}`,
    tour_id: `t-0${index + 1}`,
    service_date: "2026-12-01",
    time_slot: "09:30",
    service_duration: "half_day",
    adults_count: 2,
    guest_contact: "alex@example.com",
    amount_guide: 360,
    total_amount: 360,
    status,
    created_at: "2026-11-22T00:00:00Z",
    updated_at: "2026-11-22T00:00:00Z",
    paymentMethod: "demo_card",
    docMasked: "P••••1234",
    insurancePlan: "none",
  }),
);

export const seedReviews: Review[] = [1, 1, 1, 2, 2, 3].map((guide, index): Review => ({
  review_id: `r-0${index + 1}`,
  order_id: index === 5 ? "o-1003" : `o-sample-${index + 1}`,
  from_role: "guest",
  to_id: `g-0${guide}`,
  rating: index % 3 === 0 ? 4 : 5,
  tags: ["Sample"],
  comment: "Sample review for the course demo.",
  created_at: "2026-11-22T00:00:00Z",
}));
