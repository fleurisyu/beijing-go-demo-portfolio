import type { Order } from "@/types";

export type OrderParty = "visitor" | "guide";
export type OrderAction = "accept" | "complete" | "requestCancel" | "approveCancel"
  | "declineCancel" | "withdrawCancel" | "forceCancel";
export const demoDeposit = 30;

export type OrderChange = { reason?: string | undefined; requestId?: string | undefined };

export function allowedActions(order: Order, role: OrderParty): OrderAction[] {
  if (order.status !== "pending" && order.status !== "confirmed") return [];

  if (order.cancel_request) {
    return order.cancel_request.requested_by === role
      ? ["withdrawCancel", "forceCancel"]
      : ["approveCancel", "declineCancel", "forceCancel"];
  }

  const actions: OrderAction[] = ["requestCancel", "forceCancel"];
  if (role === "guide") actions.unshift(order.status === "pending" ? "accept" : "complete");
  return actions;
}

export function applyOrderAction(order: Order, role: OrderParty, action: OrderAction,
  change: OrderChange, timestamp: string, requestId: string): Order | null {
  if (!allowedActions(order, role).includes(action)) return null;

  const next = { ...order, updated_at: timestamp };
  const reason = (change.reason ?? "").trim().slice(0, 200);
  const request = order.cancel_request;

  switch (action) {
    case "accept":
      return { ...next, status: "confirmed" };
    case "complete":
      return { ...next, status: "completed" };
    case "requestCancel":
      if (!reason) return null;
      return { ...next, cancel_request: { request_id: requestId, requested_by: role, reason, requested_at: timestamp } };
    case "forceCancel":
      if (!reason) return null;
      delete next.cancel_request;
      return { ...next, status: "cancelled", cancel_reason: reason,
        forced_cancellation: { cancelled_by: role, deposit_deducted: demoDeposit } };
    case "approveCancel":
    case "declineCancel":
    case "withdrawCancel":
      if (!request || request.request_id !== change.requestId) return null;
      delete next.cancel_request;
      return action === "approveCancel" ? { ...next, status: "cancelled", cancel_reason: request.reason } : next;
  }
}
