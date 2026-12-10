import type { AiFallbackReason, AiToolCall } from "../../../src/types/phase2";

export interface AiMetrics {
  toolCalls: AiToolCall[];
  promptTokens?: number;
  completionTokens?: number;
  safetyTokens?: number;
  budgetWarning?: boolean;
  llmRound?: "catalog" | "itinerary";
  llmLatencyMs?: number;
  llmErrorCode?: string;
}

export function logAiEvent(entry: {
  requestId: string;
  status: "ok" | "fallback" | "error";
  fallbackReason?: AiFallbackReason;
  errorCode?: string;
  latencyMs: number;
  metrics: AiMetrics;
  debug: boolean;
}): void {
  const { requestId, status, fallbackReason, errorCode, latencyMs, metrics, debug } = entry;
  console.info(JSON.stringify({
    requestId, route: "/api/ai-plan", status, fallbackReason, errorCode, latencyMs,
    llmRound: metrics.llmRound, budgetWarning: metrics.budgetWarning, safetyTokens: metrics.safetyTokens,
    llmLatencyMs: metrics.llmLatencyMs, promptTokens: metrics.promptTokens, completionTokens: metrics.completionTokens,
    toolCalls: metrics.toolCalls.map(({ name, status: toolStatus, latencyMs: time, errorCode: code, resultCount }) => ({
      name, status: toolStatus, latencyMs: time, errorCode: code, ...(debug ? { resultCount } : {}),
    })),
  }));
}
