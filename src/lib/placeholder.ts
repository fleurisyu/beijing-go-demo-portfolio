import type { PlaceholderAction, PlaceholderResult } from "../types/phase2";

const actions: Record<PlaceholderAction, true> = {
  real_booking: true,
  real_payment: true,
  real_insurance: true,
  real_id_upload: true,
  real_review: true,
  guide_onboarding: true,
  guide_payout: true,
  guide_invitation: true,
  guide_recruitment: true,
  guide_availability: true,
  guide_application: true,
  real_notification: true,
};

const message = "This is a demo placeholder. No real request was sent.";

export function isPlaceholderAction(value: unknown): value is PlaceholderAction {
  return typeof value === "string" && Object.hasOwn(actions, value);
}

export function placeholder(action: PlaceholderAction): PlaceholderResult {
  return { ok: false, code: "DEMO_PLACEHOLDER", action, message };
}
