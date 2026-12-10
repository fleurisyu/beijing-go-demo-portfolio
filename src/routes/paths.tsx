import { lazy } from "react";
import { Navigate, type RouteObject } from "react-router";

const Welcome = lazy(() => import("./welcome"));
const DemoLogin = lazy(() => import("./login"));
const DemoLogout = lazy(() => import("./logout"));
const Home = lazy(() => import("./home"));
const AiPlan = lazy(() => import("./ai-plan"));
const Tours = lazy(() => import("./tours"));
const Guides = lazy(() => import("./guides"));
const GuideRequests = lazy(() => import("./guide-requests"));
const GuideInvitation = lazy(() => import("./guide-invitation"));
const GuideDetail = lazy(() => import("./guide.$guideId"));
const Booking = lazy(() => import("./booking.{-$guideId}"));
const Orders = lazy(() => import("./orders"));
const OrderDetail = lazy(() => import("./order.$orderId"));
const GuideOrders = lazy(() => import("./guide.orders"));
const GuideOrderDetail = lazy(() => import("./guide.order.$orderId"));
const TourDetail = lazy(() => import("./tour.$tourId"));
const Favorites = lazy(() => import("./favorites"));
const UserCenter = lazy(() => import("./me"));

export const routes: RouteObject[] = [
  { path: "/welcome", element: <Welcome /> },
  { path: "/login", element: <DemoLogin /> },
  { path: "/logout", element: <DemoLogout /> },
  { path: "/", element: <Home /> },
  { path: "/ai-plan", element: <AiPlan /> },
  { path: "/tours", element: <Tours /> },
  { path: "/guides", element: <Guides /> },
  { path: "/guide-requests", element: <GuideRequests /> },
  { path: "/guide-requests/invite/:guideId", element: <GuideInvitation /> },
  { path: "/guide/:guideId", element: <GuideDetail /> },
  { path: "/booking/:guideId?", element: <Booking /> },
  { path: "/orders", element: <Orders /> },
  { path: "/order/:orderId", element: <OrderDetail /> },
  { path: "/guide/orders", element: <GuideOrders /> },
  { path: "/guide/order/:orderId", element: <GuideOrderDetail /> },
  { path: "/tour/:tourId", element: <TourDetail /> },
  { path: "/favorites", element: <Favorites /> },
  { path: "/me", element: <UserCenter /> },
  { path: "*", element: <Navigate to="/" replace /> },
];
