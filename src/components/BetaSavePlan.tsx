import { Link } from "react-router";
import { betaCopy } from "@/content/beta";
import type { AiPlanCustomPreferences } from "@/lib/ai/types";
import { useBetaSubmission } from "@/lib/betaSubmission";
import { tripForGuide } from "@/lib/guideRequests";
import { useLanguage } from "@/lib/language";
import type { AiPlan } from "@/types";

export function BetaSavePlan({ plan, preferences }: { plan: AiPlan; preferences: AiPlanCustomPreferences }) {
  const { locale } = useLanguage();
  const labels = betaCopy[locale];
  const { status, submit } = useBetaSubmission();
  const { groupSize } = tripForGuide(plan, preferences);
  return (
    <>
      <button className="action action-secondary" type="button" disabled={status === "pending" || status === "saved"}
        onClick={() => {
          void submit({ table: "saved_plans", values: { plan_json: { ...plan, preferences: { ...preferences, groupSize } } } });
        }}>
        {status === "saved" ? labels.planSaved : status === "pending" ? labels.saving : labels.saveToAccount}
      </button>
      <p role="status" className="sr-only">{status === "saved" ? labels.planSaved : ""}</p>
      {status === "saved" && <Link className="text-action" to="/saved-plans">{labels.savedPlans}</Link>}
      {status === "error" && <p className="form-error" role="alert">{labels.planSaveFailed}</p>}
    </>
  );
}
