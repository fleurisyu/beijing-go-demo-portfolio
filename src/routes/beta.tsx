import { lazy } from "react";
import type { RouteObject } from "react-router";
import { useRole } from "@/lib/role";
import { routes } from "./paths";

const BetaLogin = lazy(() => import("@/pages/BetaLogin").then(({ BetaLogin }) => ({ default: BetaLogin })));
const BetaAccount = lazy(() => import("@/pages/BetaAccount").then(({ BetaAccount }) => ({ default: BetaAccount })));
const BetaLogout = lazy(() => import("@/pages/BetaAccount").then(({ BetaLogout }) => ({ default: BetaLogout })));
const BetaPrivacy = lazy(() => import("@/pages/BetaPrivacy").then(({ BetaPrivacy }) => ({ default: BetaPrivacy })));
const BetaOnboarding = lazy(() => import("@/pages/BetaOnboarding").then(({ BetaOnboarding }) => ({ default: BetaOnboarding })));
const BetaSetPassword = lazy(() => import("@/pages/BetaSetPassword").then(({ BetaSetPassword }) => ({ default: BetaSetPassword })));
const SavedPlans = lazy(() => import("@/pages/BetaSavedPlans").then(({ BetaSavedPlans }) => ({ default: BetaSavedPlans })));
const Consultation = lazy(() => import("@/pages/BetaConsultation").then(({ BetaConsultation }) => ({ default: BetaConsultation })));
const Feedback = lazy(() => import("@/pages/BetaFeedback").then(({ BetaFeedback }) => ({ default: BetaFeedback })));
const GuideRequests = lazy(() => import("./guide-requests"));
const ServiceOrders = lazy(() => import("@/pages/ServiceOrders"));
const GuideReviews = lazy(() => import("@/pages/GuideReviews"));
const GuideMessages = lazy(() => import("@/pages/GuideMessages").then(({ GuideMessages }) => ({ default: GuideMessages })));

function BetaGuideRequests() {
  const { role } = useRole();
  return role === "guide" ? <GuideRequests /> : <Consultation />;
}

const betaPages: Record<string, RouteObject["element"]> = {
  "/welcome": <BetaLogin />,
  "/guide/orders": <ServiceOrders guide />,
  "/guide/order/:orderId": <ServiceOrders guide />,
  "/login": <BetaLogin />,
  "/logout": <BetaLogout />,
  "/me": <BetaAccount />,
  "/guide-requests": <BetaGuideRequests />,
  "/guide-requests/invite/:guideId": <BetaGuideRequests />,
};
const demoTransactionPaths = new Set(["/booking/:guideId?", "/orders", "/order/:orderId"]);

export const betaRoutes: RouteObject[] = [
  { path: "/orders", element: <ServiceOrders /> },
  { path: "/admin/guides", element: <GuideReviews /> },
  { path: "/privacy", element: <BetaPrivacy /> },
  { path: "/onboarding", element: <BetaOnboarding /> },
  { path: "/set-password", element: <BetaSetPassword /> },
  { path: "/guide/messages", element: <GuideMessages /> },
  { path: "/saved-plans/:planId?", element: <SavedPlans /> },
  { path: "/feedback", element: <Feedback /> },
  ...routes.filter(({ path }) => !demoTransactionPaths.has(path ?? "")).map((route) => ({
    ...route, element: betaPages[route.path ?? ""] ?? route.element,
  })),
];
