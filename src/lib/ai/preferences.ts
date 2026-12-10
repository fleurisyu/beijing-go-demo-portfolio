import type { AiPlanInput } from "../../types";
import type { BudgetRange } from "./types";

export const maxBudgetAmount = 1_000_000;
export const maxGroupSize = 99;
export const maxWishLength = 120;

function isBudgetAmount(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= maxBudgetAmount;
}

export function isBudgetRange(value: unknown): value is BudgetRange {
  if (!value || typeof value !== "object" || !("min" in value) || !("max" in value)) return false;
  return isBudgetAmount(value.min) && isBudgetAmount(value.max) && value.min <= value.max;
}

export function isGroupSize(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= maxGroupSize;
}

export function budgetTier(range: BudgetRange): AiPlanInput["budget"] {
  const midpoint = (range.min + range.max) / 2;
  return midpoint < 120 ? "low" : midpoint < 250 ? "medium" : "high";
}

export function groupTier(size: number): AiPlanInput["group"] {
  return size === 1 ? "solo" : size === 2 ? "couple" : "friends";
}

export function normalizeWish(wish: string): string {
  return wish.trim().replace(/\s+/g, " ");
}
