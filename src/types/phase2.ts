export type * from "../lib/ai/types";
export type * from "../lib/map/types";

export type PlaceholderAction =
  | "real_booking"
  | "real_payment"
  | "real_insurance"
  | "real_id_upload"
  | "real_review"
  | "guide_onboarding"
  | "guide_payout"
  | "guide_invitation"
  | "guide_recruitment"
  | "guide_availability"
  | "guide_application"
  | "real_notification";

export interface PlaceholderResult {
  ok: false;
  code: "DEMO_PLACEHOLDER";
  action: PlaceholderAction;
  message: string;
}
