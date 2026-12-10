import { useSyncExternalStore } from "react";
import { seedReviews } from "@/mocks/orders";
import type { Guide, Review } from "@/types";
import { latestOrders } from "./orders";
import { demoReset, reviewsKey, withBrowserLock } from "./storage";

export const reviewTags = ["friendly", "knowledgeable", "goodPace"] as const;
const eventName = "beijing-go-reviews-changed";
let cachedKey: string | null | undefined;
let cached = seedReviews;

function isReview(value: unknown): value is Review {
  if (!value || typeof value !== "object") return false;
  const review = value as Partial<Review>;
  return typeof review.review_id === "string" && typeof review.order_id === "string"
    && typeof review.to_id === "string" && review.from_role === "guest"
    && typeof review.rating === "number" && Number.isInteger(review.rating) && review.rating >= 1 && review.rating <= 5
    && typeof review.comment === "string" && typeof review.created_at === "string"
    && Array.isArray(review.tags) && review.tags.every((tag) => typeof tag === "string");
}

function parseReviews(raw: string | null) {
  if (!raw) return seedReviews;
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return seedReviews;
    const seeds = new Map(seedReviews.map((review) => [review.review_id, review]));
    return data.filter(isReview).map((review) => seeds.get(review.review_id) ?? review);
  } catch {
    return seedReviews;
  }
}

function snapshot() {
  try {
    const raw = localStorage.getItem(reviewsKey);
    if (raw !== cachedKey) {
      cachedKey = raw;
      cached = parseReviews(raw);
    }
    return cached;
  } catch {
    return seedReviews;
  }
}

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === reviewsKey || event.key === null) listener();
  };
  window.addEventListener(eventName, listener);
  window.addEventListener(demoReset, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(eventName, listener);
    window.removeEventListener(demoReset, listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useReviews() {
  return useSyncExternalStore(subscribe, snapshot);
}

export function guideReviewSummary(guide: Guide, reviews: Review[]): Pick<Guide, "review_count" | "rating"> {
  const written = reviews.filter((review) => review.to_id === guide.guide_id);
  if (!written.length) return { review_count: 0 };
  return {
    review_count: written.length,
    rating: written.reduce((sum, review) => sum + review.rating, 0) / written.length,
  };
}

type ReviewError = "ratingError" | "commentError" | "reviewExists" | "storageFailed" | "staleOrder";

export async function submitReview(orderId: string, rating: number, comment: string, tags: string[]): Promise<ReviewError | null> {
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) return "ratingError";
  const clean = comment.trim();
  if (clean.length < 3 || clean.length > 300) return "commentError";

  try {
    return await withBrowserLock<ReviewError | null>("beijing-go-reviews", () => {
      const orders = latestOrders();
      const reviews = parseReviews(localStorage.getItem(reviewsKey));
      if (reviews.some((review) => review.order_id === orderId)) return "reviewExists";
      const order = orders.find((item) => item.order_id === orderId);
      if (!order || order.status !== "completed" || order.guest_id !== "guest-demo-01"
        || typeof order.guide_id !== "string") return "staleOrder";

      const review: Review = {
        review_id: `review-${orderId}`, order_id: orderId, from_role: "guest",
        to_id: order.guide_id, rating, comment: clean,
        tags: reviewTags.filter((tag) => tags.includes(tag)),
        created_at: new Date().toISOString(),
      };
      localStorage.setItem(reviewsKey, JSON.stringify([review, ...reviews]));
      window.dispatchEvent(new Event(eventName));
      return null;
    });
  } catch {
    return "storageFailed";
  }
}
