import { matchRoutes } from "react-router";
import { describe, expect, it } from "vitest";
import { betaRoutes } from "@/routes/beta";
import { routes } from "@/routes/paths";
import { demoDestination, isDemoRole } from "@/lib/demoSession";
import { buildAiPlan } from "@/lib/aiPlan";
import { tripForGuide, tripFromState } from "@/lib/guideRequests";
import { readRole } from "@/lib/storage";

describe("App routing", () => {
  it.each([
    ["/", "/"],
    ["/welcome", "/welcome"],
    ["/login", "/login"],
    ["/logout", "/logout"],
    ["/ai-plan", "/ai-plan"],
    ["/tours", "/tours"],
    ["/guides", "/guides"],
    ["/guide-requests", "/guide-requests"],
    ["/guide-requests/invite/g-01", "/guide-requests/invite/:guideId"],
    ["/guide/g-01", "/guide/:guideId"],
    ["/booking", "/booking/:guideId?"],
    ["/booking/g-01", "/booking/:guideId?"],
    ["/orders", "/orders"],
    ["/order/o-1001", "/order/:orderId"],
    ["/guide/orders", "/guide/orders"],
    ["/guide/order/o-1001", "/guide/order/:orderId"],
    ["/admin", "*"],
    ["/tour/t-01", "/tour/:tourId"],
    ["/favorites", "/favorites"],
    ["/me", "/me"],
    ["/unknown-page", "*"],
  ])("matches %s to %s", (url, route) => {
    expect(matchRoutes(routes, url)?.at(-1)?.route.path).toBe(route);
  });
});

describe("Beta routing", () => {
  it.each([
    ["/login", "/login"],
    ["/privacy", "/privacy"],
    ["/me", "/me"],
    ["/guide/orders", "/guide/orders"],
    ["/guide-requests", "/guide-requests"],
    ["/guide-requests/invite/g-01", "/guide-requests/invite/:guideId"],
    ["/saved-plans", "/saved-plans/:planId?"],
    ["/saved-plans/17f6431e-2481-49a9-9ac5-790eeb46d3e1", "/saved-plans/:planId?"],
    ["/feedback", "/feedback"],
    ["/booking/g-01", "*"],
    ["/orders", "/orders"],
    ["/admin", "*"],
  ])("matches %s to %s", (url, route) => {
    expect(matchRoutes(betaRoutes, url)?.at(-1)?.route.path).toBe(route);
  });
});

describe("Demo login destinations", () => {
  it("restores a shared visitor route including its query", () => {
    expect(demoDestination("visitor", { next: "/tour/t-01?theme=History" })).toBe("/tour/t-01?theme=History");
  });

  it("preserves a direct guide order link for the guide role", () => {
    expect(demoDestination("guide", { next: "/guide/order/o-1001" })).toBe("/guide/order/o-1001");
    expect(demoDestination("guide", { next: "/guide-requests?tab=guides" })).toBe("/guide-requests?tab=guides");
  });

  it("uses the role's home when a shared page belongs to another identity", () => {
    expect(demoDestination("visitor", { next: "/guide/orders" })).toBe("/");
    expect(demoDestination("guide", { next: "/tour/t-01" })).toBe("/guide/orders");
  });

  it("opens the visitor workspace for a legacy administrator session", () => {
    expect(isDemoRole("admin")).toBe(false);
    const previous = sessionStorage.getItem("bg_role");
    sessionStorage.setItem("bg_role", "admin");
    try {
      expect(readRole()).toBe("visitor");
    } finally {
      if (previous === null) sessionStorage.removeItem("bg_role");
      else sessionStorage.setItem("bg_role", previous);
    }
  });

  it("returns from User center to the visitor booking", () => {
    expect(demoDestination("visitor", { next: "/booking/g-01?rate=day" })).toBe("/booking/g-01?rate=day");
  });

  it("rejects outside URLs and returning to login", () => {
    expect(demoDestination("visitor", { next: "//example.invalid" })).toBe("/");
    expect(demoDestination("visitor", { next: "/login" })).toBe("/");
    expect(demoDestination("visitor", { next: "/logout" })).toBe("/");
  });
});

it("carries the full itinerary and custom preferences into the guide flow", () => {
  const custom = { groupSize: 5, budgetRange: { min: 100, max: 300 }, wish: "想去什刹海" };
  const itinerary = buildAiPlan({
    interests: ["History"], days: 2, pace: "balanced", budget: "medium", group: "friends",
  }, 0, custom.wish);
  expect(tripFromState({ guideTrip: tripForGuide(itinerary, custom) })).toEqual({ days: itinerary.days, ...custom });
});
