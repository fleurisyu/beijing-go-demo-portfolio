import type { AiConfig } from "./config";
import type { betaService } from "./betaAuth";
import { isRecord } from "./schema";

const statuses = ["allowed", "auth_required", "quota_exceeded", "global_quota_exceeded",
  "daily_budget_exceeded", "monthly_budget_exceeded"] as const;

export async function reserveQuota(
  service: NonNullable<ReturnType<typeof betaService>>, token: string, config: AiConfig["quota"], signal: AbortSignal,
) {
  const response = await service("/rest/v1/rpc/reserve_my_plan", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ p_user_limit: config.userLimit, p_site_limit: config.siteLimit }),
    signal,
  }, token);
  if (!response.ok) throw new Error("QUOTA_UNAVAILABLE");

  const rows: unknown = await response.json();
  const row: unknown = Array.isArray(rows) && rows.length === 1 ? rows[0] : null;
  if (!isRecord(row)) throw new Error("QUOTA_RESPONSE");
  const status = statuses.find((value) => value === row["status"]);
  const { remaining, budget_warning: budgetWarning } = row;
  if (!status || typeof remaining !== "number" || !Number.isInteger(remaining)
    || remaining < -1 || remaining >= config.userLimit || typeof budgetWarning !== "boolean") {
    throw new Error("QUOTA_RESPONSE");
  }
  return { status, remaining, budgetWarning };
}
