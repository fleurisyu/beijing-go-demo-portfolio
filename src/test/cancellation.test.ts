import { describe, expect, it } from "vitest";
import { allowedActions, applyOrderAction, demoDeposit } from "@/lib/cancellation";
import { seedOrders } from "@/mocks/orders";

const order = seedOrders.find((item) => item.status === "confirmed");
if (!order) throw new Error("The confirmed order fixture is missing.");
const timestamp = "2026-11-22T12:00:00.000Z";

describe("Demo cancellation", () => {
  it("keeps the current status until the other side agrees", () => {
    const requested = applyOrderAction(order, "visitor", "requestCancel", { reason: "Demo schedule change" }, timestamp, "r1");
    expect(requested?.status).toBe("confirmed");
    if (!requested) throw new Error("Expected a cancellation request.");
    expect(applyOrderAction(requested, "visitor", "approveCancel", { requestId: "r1" }, timestamp, "")).toBeNull();
    expect(applyOrderAction(requested, "guide", "approveCancel", { requestId: "stale" }, timestamp, "")).toBeNull();
    const approved = applyOrderAction(requested, "guide", "approveCancel", { requestId: "r1" }, timestamp, "");
    expect(approved?.status).toBe("cancelled");
    expect(approved?.forced_cancellation).toBeUndefined();
  });

  it("leaves the order in its current status when the other side declines", () => {
    const requested = applyOrderAction(order, "guide", "requestCancel", { reason: "Demo schedule change" }, timestamp, "r2");
    if (!requested) throw new Error("Expected a cancellation request.");
    const declined = applyOrderAction(requested, "visitor", "declineCancel", { requestId: "r2" }, timestamp, "");
    expect(declined?.status).toBe("confirmed");
    expect(declined?.cancel_request).toBeUndefined();
  });

  it("requires a reason and records a single deduction on forced cancellation", () => {
    expect(applyOrderAction(order, "guide", "forceCancel", { reason: " " }, timestamp, "")).toBeNull();
    const forced = applyOrderAction(order, "guide", "forceCancel", { reason: "Demo schedule change" }, timestamp, "");
    expect(forced?.status).toBe("cancelled");
    expect(forced?.forced_cancellation).toEqual({ cancelled_by: "guide", deposit_deducted: demoDeposit });
    if (!forced) throw new Error("Expected a forced cancellation.");
    expect(allowedActions(forced, "guide")).toEqual([]);
    expect(allowedActions(forced, "visitor")).toEqual([]);
  });
});
