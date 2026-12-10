import { Link, Navigate, useParams } from "react-router";
import { FavoriteButton } from "@/components/FavoriteButton";
import { CardImage, EmptyState, GuideCard, MapPlaceholder, Tag } from "@/components/ui-kit";
import { renminbi } from "@/lib/discovery";
import { fill, localize, useLanguage } from "@/lib/language";
import { guides, tours } from "@/mocks";
import { tourInfo } from "@/mocks/discovery";
import { pois } from "@/mocks/pois";
import { Placeholder } from "./Placeholder";

export function TourDetail() {
  const { copy, locale } = useLanguage();
  const { tourId } = useParams();
  const tour = tours.find((item) => item.tour_id === tourId && item.status === "online");
  if (!tour) return <Navigate to="/tours" replace state={{ tourMissing: true }} />;

  const details = tourInfo(tour.tour_id);
  const title = locale === "zh" ? tour.title_cn : tour.title_en;
  const matching = guides.filter((guide) => guide.audit_status === "approved" && guide.specialties.includes(tour.theme));
  const filters = new URLSearchParams({ specialty: tour.theme, tourId: tour.tour_id });

  return (
    <Placeholder title={title} note={copy.tourDetailIntro}>
      <div className="booking-actions">
        <Link className="text-action" to="/tours">{copy.goBackToTours}</Link>
        <FavoriteButton kind="tours" id={tour.tour_id} />
      </div>
      <div className="order-detail-layout">
        <section className="order-panel">
          <CardImage src={tour.cover} />
          <h2 className="card-title">{copy.tourOverview}</h2>
          {locale === "en" && <p lang="zh-CN">{tour.title_cn}</p>}
          <div className="flex flex-wrap gap-2">
            <Tag>{localize(copy, tour.theme)}</Tag><Tag>{copy[tour.duration]}</Tag>
          </div>
          {details && (
            <dl className="order-facts">
              <div><dt>{copy.groupSize}</dt><dd>{details.groupSize}</dd></div>
              <div><dt>{copy.budget}</dt><dd>{details.budgetRange.map((amount) => renminbi(locale, amount)).join("–")}</dd></div>
              <div><dt>{copy.walking}</dt><dd>{copy[details.walking]}</dd></div>
            </dl>
          )}
          <h2 className="card-title">{copy.alternatives}</h2>
          <p>{copy.alternativeHint}</p>
        </section>
        <section className="order-panel">
          <h2 className="card-title">{copy.placesLabel}</h2>
          <ol className="itinerary-list">
            {tour.itinerary.map((stop) => {
              const place = pois.find((item) => item.poi_id === stop.poi_id);
              return (
                <li key={stop.order}>
                  <time dateTime={stop.time_slot}>{stop.time_slot}</time>
                  <div>
                    <h3>{place ? locale === "zh" ? place.name_cn : place.name_en : stop.poi_id}</h3>
                    <p>{fill(copy.minutes, stop.duration_min)} · {stop.transport === "walk" ? copy.walk : copy.metro}</p>
                  </div>
                </li>
              );
            })}
          </ol>
          <MapPlaceholder pointCount={tour.itinerary.length} />
        </section>
      </div>
      <section className="space-y-4">
        <div className="section-heading">
          <h2>{copy.guides}</h2>
          <Link className="action" to={`/guides?${filters}`}>{copy.findForTour}</Link>
        </div>
        {matching.length ? (
          <div className="card-grid">
            {matching.map((guide) => (
              <GuideCard key={guide.guide_id} guide={guide} heading="h3" action={
                <Link className="action action-secondary"
                  to={`/guide/${guide.guide_id}?${new URLSearchParams({ tourId: tour.tour_id })}`}>
                  {copy.viewProfile}
                </Link>
              } />
            ))}
          </div>
        ) : <EmptyState title={copy.noMatchingGuides} hint={copy.filterEmptyHint} />}
      </section>
    </Placeholder>
  );
}
