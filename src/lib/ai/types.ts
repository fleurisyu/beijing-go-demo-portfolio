import type { AiPlan, AiPlanInput, Destination, DestinationSpread } from "../../types";

export type AiPlanSource = "llm" | "fallback";

export type AiFallbackReason =
  | "local_only"
  | "timeout"
  | "quota_exceeded"
  | "auth_required"
  | "global_quota_exceeded"
  | "daily_budget_exceeded"
  | "monthly_budget_exceeded"
  | "quota_unavailable"
  | "llm_error"
  | "tool_error"
  | "invalid_output"
  | "config_missing";

export interface BudgetRange {
  min: number;
  max: number;
}

export interface AiPlanCustomPreferences {
  destinations?: Destination[];
  destinationSpread?: DestinationSpread;
  budgetRange?: BudgetRange;
  groupSize?: number;
  wish?: string;
}

export interface AiPlanPreviousItem {
  poiId: string;
  start: string;
  durationMin: number;
  transport: string;
  activity?: string;
}

export interface AiPlanPreviousDay {
  items: AiPlanPreviousItem[];
}

export interface AiPlanAdjustment {
  kind: "new_activities";
  previous: AiPlanPreviousDay[];
}

export interface AiPlanRequest extends AiPlanInput, AiPlanCustomPreferences {
  locale: "en" | "zh";
  adjust?: AiPlanAdjustment;
}

export type AiToolName = "search_pois" | "get_tour_by_theme";

export interface AiToolCall {
  id: string;
  name: AiToolName;
  status: "ok" | "error";
  latencyMs: number;
  resultCount?: number;
  errorCode?: string;
}

export interface AiPlanMeta {
  source: AiPlanSource;
  model: string | null;
  latencyMs: number;
  toolCalls: AiToolCall[];
  quotaRemaining: number; // -1 means the quota is unknown.
  requestId: string;
}

export interface AiPlanSuccess {
  status: "ok";
  plan: AiPlan;
  meta: AiPlanMeta;
}

export interface AiPlanFallback {
  status: "fallback";
  plan: null;
  fallbackReason: AiFallbackReason;
  meta: AiPlanMeta;
}

export type AiPlanResponse = AiPlanSuccess | AiPlanFallback;

export type AiApiErrorCode =
  | "BAD_REQUEST"
  | "METHOD_NOT_ALLOWED"
  | "PAYLOAD_TOO_LARGE"
  | "INTERNAL";

export interface AiApiError {
  error: {
    code: AiApiErrorCode;
    message: string;
    fields?: Record<string, string>;
    requestId: string;
  };
}
