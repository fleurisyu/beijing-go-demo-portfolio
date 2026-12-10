import { useEffect, useState } from "react";
import { useLanguage } from "@/lib/language";
import { poiById } from "@/lib/aiPlan";
import type { AiPlanDay, Destination } from "@/types";

type Leg = { meters: number; seconds: number };
type Answer = { request: string; legs: (Leg | null)[] };

export function TravelLegs({ day, origin }: { day: AiPlanDay; origin?: Destination | undefined }) {
  const { locale } = useLanguage();
  const zh = locale === "zh";
  const [mode, setMode] = useState("driving");
  const [attempt, retry] = useState(0);
  const [answer, setAnswer] = useState<Answer>();
  const stops = day.items.map(item => {
    const poi = poiById.get(item.poiId);
    return { name: item.destination?.name ?? (zh ? poi?.name_cn : poi?.name_en) ?? item.name,
      location: item.destination ?? poi?.location, amap: item.destination?.amap };
  });
  if (origin) stops.unshift({ name: origin.name, location: origin, amap: origin.amap });
  const points = stops.map(({ location, amap }) => amap ? { lng: amap[0], lat: amap[1], native: true }
    : location ? { lng: location.lng, lat: location.lat, native: false } : null);
  const request = points.length >= 2 && points.every(Boolean) ? JSON.stringify({ mode, points }) : "";
  useEffect(() => {
    if (!request) return;
    const controller = new AbortController();
    async function load() {
      try {
        const response = await fetch("/api/travel-legs", { method: "POST", credentials: "omit", headers: { "content-type": "application/json" },
          body: request, signal: AbortSignal.any([controller.signal,AbortSignal.timeout(12_000)]) });
        if (!response.ok) throw Error();
        const data = await response.json();
        if (!Array.isArray(data.legs) || data.legs.length !== JSON.parse(request).points.length - 1) throw Error();
        const legs = data.legs.map((leg: Leg | null) => leg && Number.isFinite(leg.meters) && Number.isFinite(leg.seconds)
          && leg.meters >= 0 && leg.seconds >= 0 ? leg : null);
        if (!controller.signal.aborted) setAnswer({ request, legs });
      } catch { if (!controller.signal.aborted) setAnswer({ request, legs: [] }); }
    }
    void load();
    return () => controller.abort();
  }, [request, attempt]);
  if (stops.length < 2) return null;
  const legs = answer?.request === request ? answer.legs : undefined;
  const display = ({meters, seconds}: Leg) => (meters / 1000).toLocaleString(locale, { maximumFractionDigits: 2 })
    + (zh ? " 公里 · 约 " : " km · about ") + Math.ceil(seconds / 60) + (zh ? " 分钟" : " min");
  const full = legs?.length === stops.length - 1 && legs.every((leg): leg is Leg => leg !== null);
  return <section className="space-y-2">
    <h3 className="card-title">{zh ? "路程与预计用时" : "Travel distance and time"}</h3>
    <div className="planning-actions">
      {["driving","walking"].map(key => <button type="button" key={key} aria-pressed={mode === key}
        className={mode === key ? "action" : "action action-secondary"} onClick={() => setMode(key)}>
        {key === "driving" ? zh ? "驾车" : "Driving" : zh ? "步行" : "Walking"}</button>)}
    </div>
    <div aria-live="polite">
      {request && !legs ? <p>{zh ? "正在查询高德路线…" : "Checking routes with AMap…"}</p> : <>
        <ol>{stops.slice(1).map((stop,i) => <li key={i}>{stops[i]?.name} → {stop.name}
          <p>{legs?.[i] ? display(legs[i]) : zh ? "高德路线暂不可用" : "AMap route unavailable"}</p></li>)}</ol>
        {full && <strong>{zh ? "当日交通合计 · " : "Day’s travel total · "}{display(legs.reduce((a,b) =>
          ({ meters: a.meters + b.meters, seconds: a.seconds + b.seconds }), { meters: 0, seconds: 0 }))}</strong>}
        {request && !full && <button type="button" className="text-action" onClick={() => { setAnswer(undefined); retry(n => n+1); }}>
          {zh ? "重新查询" : "Retry routes"}</button>}
      </>}
    </div>
  </section>;
}
