import { Suspense, useEffect } from "react";
import { Navigate, useLocation, useRoutes } from "react-router";
import { PublicHome } from "@/pages/PublicHome";
import { WechatCallback, wechatCallbackPath } from "@/components/WechatEntry";
import { wechatEnabled } from "@/lib/betaConfig";
import { AppShell } from "@/components/AppShell";
import { PageBoundary } from "@/components/PageBoundary";
import { useBetaAuth } from "@/lib/betaAuth";
import { BookingDraftProvider } from "@/lib/booking";
import { demoDestination, demoIdentities, isDemoEntry, isDemoLogout, useDemoSession } from "@/lib/demoSession";
import { useLanguage } from "@/lib/language";
import { useRole } from "@/lib/role";
import { betaRoutes } from "@/routes/beta";
import { routes } from "@/routes/paths";

export function App() {
  const { copy } = useLanguage();
  const beta = useBetaAuth();
  const demo = useDemoSession();
  const active = beta ? Boolean(beta.session) : demo.active;
  const { role, adminView } = useRole();
  const { pathname, search, hash, state } = useLocation();
  const page = useRoutes(beta ? betaRoutes : routes);
  const path = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  const isEntry = isDemoEntry(pathname);
  const isPrivacy = Boolean(beta) && path === "/privacy";
  const isLogout = isDemoLogout(pathname);
  const isOnboarding = path === "/onboarding";
  const isSetPassword = path === "/set-password";
  const changePassword = isSetPassword && new URLSearchParams(search).get("change") === "1";
  const needsOnboarding = Boolean(beta?.session) && beta?.onboarded === false;
  const needsPassword = Boolean(beta?.session) && beta?.onboarded !== false
    && !beta?.passwordSet && !beta?.passwordSkipped;

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  if (wechatEnabled && beta && path === wechatCallbackPath) return <main className="entry-shell"><WechatCallback /></main>;
  if (beta && !beta.ready && !isPrivacy) return <main className="entry-shell"><p role="status">{copy.loading}</p></main>;
  if (beta && !active && path === "/") return <main className="entry-shell"><PublicHome /></main>;
  if (active && isEntry) return <Navigate to={beta && new URLSearchParams(search).get("register") === "1" ? "/me" : demoDestination(role, state)} replace />;
  if (!active && !isEntry && !isLogout && !isPrivacy) {
    return <Navigate to={beta ? "/" : "/welcome"} replace state={{ next: pathname + search + hash }} />;
  }
  if (needsOnboarding && !isOnboarding && !isPrivacy && !isLogout) {
    return <Navigate to="/onboarding" replace />;
  }
  if (active && beta?.onboarded && isOnboarding) return <Navigate to="/me" replace />;
  if (needsPassword && !isSetPassword && !isPrivacy && !isLogout) {
    return <Navigate to="/set-password" replace />;
  }
  if (active && beta?.passwordSet && isSetPassword && !changePassword) {
    return <Navigate to="/me" replace />;
  }

  if (beta && active && !isPrivacy && path !== "/feedback" && !isLogout && path !== "/me" && !isOnboarding && !isSetPassword) {
    const guideOrders = path === demoIdentities.guide.home || path.startsWith("/guide/order/");
    if (role === "visitor" && guideOrders) return <Navigate to="/me" replace />;
    if (role === "guide" && !guideOrders && path !== "/guide-requests" && path !== "/guide/messages") {
      return <Navigate to={demoIdentities.guide.home} replace />;
    }
  }
  if (active && beta?.canReview && adminView && !["/me","/admin/guides","/logout","/privacy","/feedback","/onboarding","/set-password"].includes(path)) return <Navigate to="/me" replace />;
  if (active && beta?.owner && !beta.visitorActive && role === "visitor" &&
    !["/me","/admin/guides","/logout","/privacy","/feedback","/onboarding","/set-password"].includes(path)) return <Navigate to="/me" replace />;
  if (active && role === "guide" && pathname === "/") return <Navigate to={demoIdentities.guide.home} replace />;

  const content = (
    <PageBoundary key={pathname}>
      <Suspense fallback={
        <section className={isEntry ? "entry-loading space-y-4" : "space-y-4"} role="status">
          <p>{copy.loading}</p>
          <div className="skeleton skeleton-heading" aria-hidden="true" />
          <div className="skeleton skeleton-card" aria-hidden="true" />
        </section>
      }>
        {page}
      </Suspense>
    </PageBoundary>
  );

  return isEntry || isPrivacy || (beta && !active) ? <main className="entry-shell">{content}</main>
    : <BookingDraftProvider><AppShell>{content}</AppShell></BookingDraftProvider>;
}
