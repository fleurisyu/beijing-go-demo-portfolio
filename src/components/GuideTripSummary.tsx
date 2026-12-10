import { guideRequests } from "@/content/guideRequests";
import { poiById } from "@/lib/aiPlan";
import type { GuideTrip } from "@/lib/guideRequests";
import { fill, useLanguage } from "@/lib/language";
import "@/styles/guideRequests.css";

export function GuideTripSummary({ trip, title }: { trip: GuideTrip; title?: string }) {
  const { copy, locale } = useLanguage();
  const labels = guideRequests[locale];
  const amount = trip.budgetRange
    ? trip.budgetRange.min.toLocaleString(locale) + "–" + trip.budgetRange.max.toLocaleString(locale) : "";
  const Heading = title ? "h2" : "h3";

  return (
    <section className="guide-trip-summary space-y-3" aria-label={title ?? labels.attachedTrip}>
      <Heading className="card-title">{title ?? labels.attachedTrip}</Heading>
      {trip.days.map((day, index) => (
        <div className="guide-trip-day" key={index}>
          <strong>{fill(copy.dayLabel, index + 1)}</strong>
          <ol>
            {day.items.map((item) => (
              <li key={item.poiId}>
                <time dateTime={item.start}>{item.start}</time>
                {" "}{locale === "zh" ? poiById.get(item.poiId)?.name_cn ?? item.name : item.name}
                {item.activity && <p>{item.activity}</p>}
              </li>
            ))}
          </ol>
        </div>
      ))}
      {(trip.wish || amount || (title && trip.groupSize)) && <div className="space-y-1 guide-trip-meta">
        {trip.wish && <p>{labels.preferredPlaces} · {trip.wish}</p>}
        {amount && <p>{fill(labels.tripBudget, amount)}</p>}
        {title && trip.groupSize && <p>{labels.travelers} · {trip.groupSize}</p>}
      </div>}
    </section>
  );
}
