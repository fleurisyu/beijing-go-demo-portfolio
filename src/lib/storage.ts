import { seedOrders, seedReviews } from "@/mocks/orders";
import type { AiPlan, Role } from "@/types";

const schema = "1";
export const ordersKey = "bg_orders";
export const reviewsKey = "bg_reviews";
export const favoritesKey = "bg_favorites";
export const orderNotesKey = "bg_order_notes";
export const guideRequestPreviewKey = "bg_guide_request_preview";
export const guideOfferPreviewKey = "bg_guide_offer_preview";
export const ordersChanged = "beijing-go-orders-changed";
export const demoReset = "beijing-go-demo-reset";
const keys = {
  version: "bg_schema_v1",
  role: "bg_role",
  plan: "bg_saved_plan",
};
export const localeKey = "bg_locale";

export function readPreference(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function writePreference(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch {
    return false;
  }
}

export function resetDemoData(): boolean {
  try {
    localStorage.removeItem(keys.version);
    localStorage.removeItem(keys.plan);
    localStorage.removeItem(orderNotesKey);
    localStorage.removeItem(guideRequestPreviewKey);
    localStorage.removeItem(guideOfferPreviewKey);
    localStorage.setItem(ordersKey, JSON.stringify(seedOrders));
    localStorage.setItem(reviewsKey, JSON.stringify(seedReviews));
    localStorage.setItem(favoritesKey, JSON.stringify({ tours: [], guides: [] }));
    localStorage.setItem(keys.version, schema);
    window.dispatchEvent(new Event(ordersChanged));
    window.dispatchEvent(new Event(demoReset));
    return true;
  } catch {
    return false;
  }
}

export function initializeDemoData() {
  if (readPreference(keys.version) !== schema) resetDemoData();
}

export function readRole(): Role {
  let role = readPreference(keys.role);
  try {
    role = sessionStorage.getItem(keys.role) ?? role;
  } catch {
    // The browser-level role is still available as a fallback.
  }
  return role === "guide" ? "guide" : "visitor";
}

export function saveRole(role: Role) {
  const saved = writePreference(keys.role, role);
  try {
    sessionStorage.setItem(keys.role, role);
    return true;
  } catch {
    return saved;
  }
}

export function savePlan(plan: AiPlan) {
  return writePreference(keys.plan, JSON.stringify(plan));
}

export async function withBrowserLock<T>(key: string, action: () => T): Promise<T> {
  if (navigator.locks) return navigator.locks.request(key, action);
  return action();
}
