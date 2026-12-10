import { useSyncExternalStore } from "react";
import { DesktopCover } from "./DesktopCover";
import { Link, useLocation } from "react-router";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { ExplorerScene } from "@/components/ExplorerScene";
import { useLanguage } from "@/lib/language";
import { usePageTitle } from "./Placeholder";

const desktopQuery = "(min-width: 701px) and (hover: hover) and (pointer: fine)";
function subscribeToDesktop(update: () => void) {
  const query = window.matchMedia(desktopQuery);
  query.addEventListener("change", update);
  return () => query.removeEventListener("change", update);
}
function isDesktop() { return window.matchMedia(desktopQuery).matches; }
export function PublicHome({ member = false }: { member?: boolean }) {
  const { locale, copy } = useLanguage();
  const { state } = useLocation();
  const zh = locale === "zh";
  usePageTitle(copy.appName);
  const desktop = useSyncExternalStore(subscribeToDesktop, isDesktop, () => false);
  if (desktop) return <DesktopCover member={member} />;
  return (
    <section className="release-home">
      {!member && (
        <header>
          <span className="release-brand">{copy.appName}</span>
          <LanguageSwitcher />
        </header>
      )}
      <div className="release-hero">
        <div className="release-intro">
          <h1>
            {zh ? (
              <>
                北京，从哪儿
                <br />
                开始逛？
              </>
            ) : (
              <>
                Where to first
                <br />
                in Beijing?
              </>
            )}
          </h1>
          <p>
            {zh
              ? "选几个想去的地方，让京游伴把它们连成一天。从第一站到最后一站，按你的节奏出发。"
              : "Pick the places on your list. Plan a day around them, at your own pace."}
          </p>
          <div className="booking-actions">
            <Link to={member ? "/ai-plan" : "/login?register=1"} className="action">
              {member
                ? zh
                  ? "规划我的路线"
                  : "Plan a route"
                : zh
                  ? "注册，开始探索"
                  : "Register to explore"}
            </Link>
            <Link
              to={member ? "/tours" : "/login"}
              state={state}
              className="action action-secondary"
            >
              {member ? (zh ? "看看路线" : "Browse routes") : zh ? "登录" : "Sign in"}
            </Link>
          </div>
        </div>
        <ExplorerScene />
      </div>
      {!member && (
        <footer>
          <Link to="/privacy" className="text-action">
            {zh ? "隐私说明" : "Privacy notice"}
          </Link>
        </footer>
      )}
    </section>
  );
}
