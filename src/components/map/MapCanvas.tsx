import { useId, useMemo, useState } from "react";
import { phase2 } from "@/content/phase2";
import { fill, useLanguage } from "@/lib/language";
import { itineraryMapData, mapDayColor } from "@/lib/map/itinerary";
import { useMap } from "@/lib/map/useMap";
import type { AiPlanDay, Destination } from "@/types";
import { MapFallback } from "./MapFallback";
import "@/styles/phase2.css";

export function MapCanvas({ days, activeDay, origin }: { days: AiPlanDay[]; activeDay: number; origin?: Destination | undefined }) {
  const { copy, locale } = useLanguage();
  const labels = phase2[locale];
  const heading = useId();
  const note = useId();
  const [opened, setOpened] = useState(false);
  const [allDays, setAllDays] = useState(false);
  const day = activeDay + 1;
  const data = useMemo(() => itineraryMapData(days, locale, origin), [days, locale, origin]);
  const markers = useMemo(() => allDays ? data.markers
    : data.markers.filter((item) => item.day === 0 || item.day === day), [data, day, allDays]);
  const routes = useMemo(() => allDays ? data.routes : data.routes.filter((item) => item.day === day), [data, day, allDays]);
  const { container, view, retry, points, retryPoints } = useMap(opened, markers, routes);
  const pointCount = markers.length;
  const label = fill(copy.dayLabel, day);

  return (
    <section className="phase2-map space-y-3" aria-labelledby={heading}>
      <header className="phase2-map-header">
        <h3 className="card-title" id={heading}>{labels.mapTitle}</h3>
        <p><span className="phase2-map-swatch" style={{ backgroundColor: mapDayColor(day) }} />{label}</p>
        {days.length > 1 && (
          <button type="button" className="text-action" aria-pressed={allDays} onClick={() => setAllDays((value) => !value)}>
            {allDays ? labels.mapActiveDay : labels.mapAllDays}
          </button>
        )}
      </header>
      {allDays && days.length > 1 && (
        <p className="phase2-map-legend">
          {days.map((_, index) => (
            <span key={index}>
              <span className="phase2-map-swatch" style={{ backgroundColor: mapDayColor(index + 1) }} />
              {fill(copy.dayLabel, index + 1)}
            </span>
          ))}
        </p>
      )}
      {!markers.length ? <MapFallback reason="no_coordinates" pointCount={pointCount} retry={retry} />
        : !opened ? (
          <button type="button" className="action action-secondary" onClick={() => setOpened(true)}>
            {labels.mapShow}
          </button>
        ) : view.kind === "fallback" ? <MapFallback reason={view.reason} pointCount={pointCount} retry={retry} />
        : (
          <>
            <div className="phase2-map-frame" aria-busy={view.kind === "loading"}>
              <div ref={container} className="phase2-map-canvas" role="region" aria-labelledby={heading}
                aria-describedby={view.kind === "ready" ? note : undefined} />
              {view.kind === "loading" && <p className="phase2-map-loading" role="status">{labels.mapLoading}</p>}
            </div>
            {view.kind === "ready" && (
              <div className="phase2-map-caption">
                <p id={note} role="status">
                  {points === "loading" ? labels.mapPointsLoading
                    : points === "unavailable" ? labels.mapPointsFailed : labels.mapLineNote}
                </p>
                {points === "unavailable" && (
                  <button type="button" className="action action-secondary" onClick={retryPoints}>
                    {labels.mapPointsRetry}
                  </button>
                )}
                {points === "ready" && markers.length < pointCount && <p>{labels.mapSomeCoordinates}</p>}
              </div>
            )}
          </>
        )}
    </section>
  );
}
