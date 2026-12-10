import type { ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { guideRequests } from "@/content/guideRequests";
import { useBetaAuth } from "@/lib/betaAuth";
import { betaEnabled } from "@/lib/betaConfig";
import { demoIdentities } from "@/lib/demoSession";
import { useLanguage } from "@/lib/language";
import { useRole } from "@/lib/role";
import { LanguageSwitcher } from "./LanguageSwitcher";

const guideOrders = demoIdentities.guide.home;

export function AppShell({ children }: { children: ReactNode }) {
  const { copy, locale } = useLanguage();
  const { role, adminView } = useRole();
  const auth = useBetaAuth();
  const admin = auth?.canReview && adminView;
  const { pathname, search } = useLocation();
  const path = pathname.toLowerCase().replace(/\/+$/, "") || "/";
  const onBoard = path === "/guide-requests";
  const showAvailability = (new URLSearchParams(search).get("tab") ?? "guides") === "guides";
  const tabs = admin ? [
    {to:"/me",label:copy.userCenter,current:path==="/me"},
    {to:"/admin/guides",label:locale==="zh"?"导游审核":"Guide reviews",current:path==="/admin/guides"},
  ] : role === "guide" ? [
    { to: guideOrders, label: copy.guideDeskNav, current: path === guideOrders || path.startsWith("/guide/order/") },
    { to: "/guide-requests?tab=travellers", label: copy.travellerRequestsNav, current: onBoard && !showAvailability },
    { to: "/guide-requests?tab=guides", label: copy.guideAvailabilityNav, current: onBoard && showAvailability },
    { to: "/guide/messages", label: locale === "zh" ? "留言" : "Messages", current: path === "/guide/messages" },
    { to: "/me", label: copy.myProfileNav, current: path === "/me" || path === "/logout" },
  ] : [
    { to: "/", label: copy.home, current: path === "/" },
    { to: "/ai-plan", label: copy.planNav, current: path === "/ai-plan" },
    { to: "/tours", label: copy.tours, current: path === "/tours" || path.startsWith("/tour/") },
    { to: "/guides", label: copy.guides, current: path === "/guides" || path.startsWith("/guide/")
      || path.startsWith("/booking") || path.startsWith("/guide-requests") },
    ...(!betaEnabled ? [{ to: "/orders", label: copy.orders, current: path === "/orders" || path.startsWith("/order/") }] : []),
  ];

  const icons: Record<string, string> = { "/": "house", "/ai-plan": "route", "/tours": "map", "/guides": "users-round" };
  const navigation = (
    <nav className={betaEnabled && role === "visitor" ? "bottom-nav beta-visitor-nav" : "bottom-nav"}
      aria-label={copy.mainNavigation}>
      {tabs.map(({ to, label, current }) => (
        <Link key={to} to={to} aria-current={current ? "page" : undefined}>
          {betaEnabled && icons[to] && <img width="18" height="18" alt="" src={`/icons/lucide/${icons[to]}.svg`} />}
          {label}
        </Link>
      ))}
    </nav>
  );
  return (
    <div className="app-shell" data-demo-role={role}>
      <a href="#main-content" className="skip-link">{copy.skip}</a>
      <header className="app-header">
        <div className="header-row">
          <Link to={admin ? "/me" : demoIdentities[role].home} className={betaEnabled ? "wordmark glass-brand" : "wordmark"}>{copy.appName}</Link>
          {betaEnabled && <div className="header-nav">{navigation}</div>}
          <div className="header-tools">
            {!admin && role === "visitor" && (
              <>
                {!betaEnabled && <Link className="role-button" to="/guide-requests"
                  aria-current={onBoard ? "page" : undefined}>{guideRequests[locale].board}</Link>}
                <Link className="role-button compact-tool" to="/favorites" title={copy.favorites}
                  aria-current={path === "/favorites" ? "page" : undefined}>
                  <span>{copy.favorites}</span>
                </Link>
                <Link className="role-button compact-tool" to="/me" title={copy.userCenter} aria-current={path === "/me" ? "page" : undefined}>
                  <span>{copy.userCenter}</span>
                </Link>
              </>
            )}
            {betaEnabled && auth?.session && (
              <Link className="role-button" to="/logout">{locale === "zh" ? "退出" : "Sign out"}</Link>
            )}
            <LanguageSwitcher compact={betaEnabled} />
          </div>
        </div>
      </header>
      {betaEnabled && <div className="mobile-nav">{navigation}</div>}
      {!betaEnabled && navigation}
      <main id="main-content" className="app-content" tabIndex={-1}>{children}</main>
    </div>
  );
}
