import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { en, type EnglishCopy } from "@/content/en";
import { zh } from "@/content/zh";
import { localeKey, readPreference, writePreference } from "./storage";

export type Locale = "en" | "zh";
type Language = { locale: Locale; copy: EnglishCopy; setLocale: (locale: Locale) => void };
const LanguageContext = createContext<Language | null>(null);

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [locale, setCurrentLocale] = useState<Locale>(
    () => readPreference(localeKey) === "zh" ? "zh" : "en",
  );

  useEffect(() => {
    document.documentElement.lang = locale === "zh" ? "zh-CN" : "en";
  }, [locale]);

  function setLocale(next: Locale) {
    setCurrentLocale(next);
    writePreference(localeKey, next);
  }

  return (
    <LanguageContext.Provider value={{ locale, copy: locale === "zh" ? zh : en, setLocale }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const language = useContext(LanguageContext);
  if (!language) throw new Error("Language provider missing.");
  return language;
}

export function fill(template: string, value: string | number) {
  return template.replace("{n}", () => String(value));
}

export function localize(copy: EnglishCopy, key: string) {
  return Object.hasOwn(copy, key) ? copy[key as keyof EnglishCopy] : key;
}
