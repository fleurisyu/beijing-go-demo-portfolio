import type { Locale } from "./language";

export function renminbi(locale: Locale, amount: number) {
  return new Intl.NumberFormat(locale === "zh" ? "zh-CN" : "en-US", {
    style: "currency",
    currency: "CNY",
    currencyDisplay: "narrowSymbol",
    maximumFractionDigits: 0,
  }).format(amount);
}

export function displayDate(locale: Locale, date: string) {
  const localDate = new Date(`${date}T12:00:00`);
  if (Number.isNaN(localDate.getTime())) return date;
  return new Intl.DateTimeFormat(locale === "zh" ? "zh-CN" : "en-GB", {
    month: "short", day: "numeric", weekday: "short",
  }).format(localDate);
}

export function addParam(params: URLSearchParams, key: string, value: string) {
  if (value) params.set(key, value);
  else params.delete(key);
}
