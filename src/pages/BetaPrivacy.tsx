import { Link } from "react-router";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { betaCopy } from "@/content/beta";
import { useBetaAuth } from "@/lib/betaAuth";
import { useLanguage } from "@/lib/language";
import { usePageTitle } from "./Placeholder";

export function BetaPrivacy() {
  const { locale } = useLanguage();
  const copy = betaCopy[locale];
  const auth = useBetaAuth();
  usePageTitle(copy.privacy);
  return (
    <article className="entry-login">
      <header className="entry-toolbar">
        <Link className="text-action" to={auth?.session ? "/me" : "/login"}>
          {auth?.session ? copy.account : copy.loginTitle}
        </Link>
        {auth?.session && (
          <Link className="text-action" to="/logout">
            {locale === "zh" ? "退出" : "Sign out"}
          </Link>
        )}
        <LanguageSwitcher />
      </header>
      <div className="entry-login-content">
        <h1 className="page-title">{copy.privacy}</h1>
        <p>{copy.privacyIntro}</p>
        {copy.privacySections.map(({ title, body }) => (
          <section key={title} className="space-y-2">
            <h2 className="card-title">{title}</h2>
            <p>{body}</p>
          </section>
        ))}
        <Link className="action action-secondary" to={auth?.session ? "/feedback" : "/login"}
          state={{ next: "/feedback" }}>
          {locale === "zh" ? "联系项目组" : "Contact the project team"}
        </Link>
      </div>
    </article>
  );
}
