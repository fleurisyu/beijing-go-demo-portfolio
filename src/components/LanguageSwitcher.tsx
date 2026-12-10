import { useLanguage } from "@/lib/language";

const languages = [
  { id: "en", lang: "en", text: "English" },
  { id: "zh", lang: "zh-CN", text: "中文" },
] as const;

export function LanguageSwitcher({ compact = false }: { compact?: boolean }) {
  const { locale, copy, setLocale } = useLanguage();

  return (
    <div className="language-switcher" role="group" aria-label={copy.localeSwitcher}>
      {languages.map(({ id, lang, text }) => (
        <button key={id} type="button" className="role-button" lang={lang}
          aria-label={text} aria-pressed={locale === id} onClick={() => setLocale(id)}>
          {compact && id === "en" ? "EN" : text}
        </button>
      ))}
    </div>
  );
}
