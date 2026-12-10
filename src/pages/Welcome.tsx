import { Link, useLocation } from "react-router";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { demoNext } from "@/lib/demoSession";
import { useLanguage } from "@/lib/language";
import { usePageTitle } from "./Placeholder";

export function Welcome() {
  const { copy, locale } = useLanguage();
  const { state } = useLocation();
  usePageTitle(copy.entryTitle);

  return (
    <section className="welcome-screen">
      <header className="entry-toolbar"><LanguageSwitcher /></header>
      <div className="welcome-main">
        <div className="welcome-copy">
          <h1>{copy.entryTitle}</h1>
          <p className="welcome-name" lang={locale === "zh" ? "en" : "zh-CN"}>{copy.entryChinese}</p>
          <p className="welcome-description">{copy.entryDescription}</p>
        </div>
        <div className="welcome-landscape" aria-hidden="true" />
      </div>
      <footer className="welcome-footer">
        <p className="text-muted-foreground">{copy.globalDisclaimer}</p>
        <Link className="action welcome-action" to="/login" state={{ next: demoNext(state) }}>
          {copy.entryContinue}
        </Link>
      </footer>
    </section>
  );
}
