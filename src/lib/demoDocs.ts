import type { Order } from "@/types";
import { demoPlans } from "./pricing";

export function identityRecord(order: Order) {
  return {
    record_id: `doc-${order.order_id}`,
    order_id: order.order_id,
    subject_type: "guest" as const,
    subject_id: order.guest_id,
    id_type: "passport" as const,
    id_number_encrypted: "DEMO-MASKED",
    id_photo_url: "demo://not-uploaded",
    extra_docs: [],
    consent_privacy: true,
    retained_until: "demo-reset",
    created_at: order.created_at,
  };
}

export function insuranceRecord(order: Order) {
  if (order.insurancePlan === "none") {
    return { insurance_id: `plan-${order.order_id}`, order_id: order.order_id, status: "not_selected" as const };
  }

  return {
    insurance_id: `plan-${order.order_id}`,
    order_id: order.order_id,
    status: "selected" as const,
    plan_name: order.insurancePlan,
    premium: order.amount_insurance ?? 0,
    coverage: String(demoPlans[order.insurancePlan].coverage),
    period: "One service day",
    insurer: "Demo Insurance Co. (fictional)",
    policy_no: "DEMO-0000",
    terms_url: "#demo-terms",
  };
}
