import { Link, Navigate, useLocation, useParams, useSearchParams } from "react-router";
import { FilterSelect } from "@/components/DiscoveryFilters";
import { BookingGuideDrawer } from "@/components/BookingGuideDrawer";
import { FavoriteButton } from "@/components/FavoriteButton";
import { GuideTripSummary } from "@/components/GuideTripSummary";
import { CardImage, Tag } from "@/components/ui-kit";
import { guideRequests } from "@/content/guideRequests";
import { betaCopy } from "@/content/beta";
import { betaEnabled } from "@/lib/betaConfig";
import { addParam, displayDate, renminbi } from "@/lib/discovery";
import { coveredStops, tripFromState } from "@/lib/guideRequests";
import { fill, localize, useLanguage } from "@/lib/language";
import { dateForGuide, guideRatePrice } from "@/lib/matchGuides";
import { guides, tours } from "@/mocks";
import { guideReviewSummary, useReviews } from "@/lib/reviews";
import type { Guide } from "@/types";
import { Placeholder } from "./Placeholder";

export function GuideDetail() {
  const { guideId } = useParams();
  const guide = guides.find((item) => item.guide_id === guideId);

  if (!guide) return <Navigate to="/guides" replace state={{ guideMissing: true }} />;

  return <GuideProfile guide={guide} />;
}

function GuideProfile({ guide }: { guide: Guide }) {
  const { copy, locale } = useLanguage();
  const { state } = useLocation();
  const trip = tripFromState(state);
  const labels = guideRequests[locale];
  const [params, setParams] = useSearchParams();
  const tour = tours.find((item) => item.tour_id === params.get("tourId"));
  const allReviews = useReviews();
  const reviews = allReviews.filter((item) => item.to_id === guide.guide_id);
  const { rating: average } = guideReviewSummary(guide, allReviews);
  const available = guide.audit_status === "approved";
  const date = dateForGuide(guide, params.get("date")) || guide.availability[0] || "";
  const rateOptions = (["hour", "day"] as const).flatMap((rate) => {
    const amount = guideRatePrice(guide, rate);
    if (amount === undefined) return [];
    const label = rate === "hour" ? copy.hourlyRate : copy.dailyRate;
    return [{ value: rate, label: `${label} · ${renminbi(locale, amount)}` }];
  });
  const rate = rateOptions.find((option) => option.value === params.get("rate"))?.value
    ?? rateOptions[0]?.value;
  const bookingParams = new URLSearchParams();
  addParam(bookingParams, "date", date);
  addParam(bookingParams, "rate", rate ?? "");
  addParam(bookingParams, "tourId", tour?.tour_id ?? "");
  const bookingEnabled = available && Boolean(date) && Boolean(rate);
  const specialties = guide.specialties.map((item) => localize(copy, item)).join(" · ");
  const rating = average === undefined ? "" : new Intl.NumberFormat(locale === "zh" ? "zh-CN" : "en-GB", {
    minimumFractionDigits: 1, maximumFractionDigits: 1,
  }).format(average);

  function change(key: "date" | "rate", value: string) {
    const next = new URLSearchParams(params);
    addParam(next, key, value);
    setParams(next, { replace: true, state });
  }

  return (
    <Placeholder title={guide.nickname} note={copy.guideDisclaimer}>
      <div className="booking-actions">
        <Link to="/guides" state={state} className="text-action">{copy.browseGuides}</Link>
        <FavoriteButton kind="guides" id={guide.guide_id} />
      </div>
      <div className="guide-detail-layout">
        <article className="guide-profile">
          <div className="guide-profile-head">
            <CardImage src={guide.avatar} portrait />
            <div className="space-y-2">
              <p>{guide.university === "Example University" ? copy.school : guide.university}</p>
              {available && <Tag>{copy.verifiedDemo}</Tag>}
              {rating && <p>{copy.rating} {fill(copy.reviewsScore, rating)}</p>}
              <p className="text-muted-foreground">
                {reviews.length ? fill(copy.reviewCount, reviews.length) : copy.noReviews}
              </p>
            </div>
          </div>

          <section className="space-y-2">
            <h2 className="card-title">{copy.aboutGuide}</h2>
            <p>{specialties ? fill(copy.guideIntro, specialties) : copy.guideDisclaimer}</p>
          </section>

          <dl className="guide-profile-facts">
            <div><dt>{copy.languagesLabel}</dt><dd>
              {guide.languages.map(({ code, level }) => (
                <Tag key={code}>{localize(copy, code)} · {localize(copy, level)}</Tag>
              ))}
            </dd></div>
            <div><dt>{copy.specialtiesLabel}</dt><dd>
              {guide.specialties.map((theme) => <Tag key={theme}>{localize(copy, theme)}</Tag>)}
            </dd></div>
            <div><dt>{copy.serviceAreas}</dt><dd>
              {guide.service_regions.map((area) => <Tag key={area}>{localize(copy, area)}</Tag>)}
            </dd></div>
            {guide.service_items?.length ? <div><dt>{copy.serviceItems}</dt><dd>
              {guide.service_items.map((item) => <Tag key={item}>{localize(copy, item)}</Tag>)}
            </dd></div> : null}
          </dl>

          {reviews.length > 0 ? (
            <details className="sample-reviews">
              <summary>{copy.reviewSummary}</summary>
              <p className="text-muted-foreground">{copy.reviewsDisclaimer}</p>
              <ul className="sample-review-list">
                {reviews.map((review) => (
                  <li key={review.review_id}>
                    <p>{fill(copy.reviewsScore, review.rating)}</p>
                    <p className="text-muted-foreground">{locale === "zh" && review.review_id.startsWith("r-") ? copy.sampleReview : review.comment}</p>
                    {review.tags.length > 0 && <p>{review.tags.map((tag) => localize(copy, tag)).join(" · ")}</p>}
                  </li>
                ))}
              </ul>
            </details>
          ) : <p className="text-muted-foreground">{copy.noReviews}</p>}
        </article>

        <aside className="discovery-filters">
          <h2 className="card-title">{copy.sampleAvailability}</h2>
          {tour && <p>{copy.selectedTour} · {locale === "zh" ? tour.title_cn : tour.title_en}</p>}
          {available && guide.availability.length ? (
            <FilterSelect label={copy.chooseDate} value={date} includeAll={false}
              options={guide.availability.map((day) => ({ value: day, label: displayDate(locale, day) }))}
              onChange={(value) => change("date", value)} />
          ) : <p className="text-muted-foreground">{available ? copy.noDates : copy.guideNotBookable}</p>}
          {!trip && rate && <FilterSelect label={copy.chooseRate} value={rate} includeAll={false}
            options={rateOptions} onChange={(value) => change("rate", value)} />}
          {betaEnabled ? (available && (
            <Link className="action" to={`/guide-requests/invite/${guide.guide_id}`} state={state}>
              {betaCopy[locale].consultationTitle}
            </Link>
          )) : trip ? (
            <>
              <GuideTripSummary trip={trip} />
              <p>{fill(labels.matchCount, coveredStops(guide, trip))}</p>
              {available && <Link className="action" to={`/guide-requests/invite/${guide.guide_id}?${new URLSearchParams({ date })}`}
                state={state}>{fill(labels.inviteTitle, guide.nickname)}</Link>}
            </>
          ) : bookingEnabled ? (
            <Link className="action" to={`/booking/${guide.guide_id}?${bookingParams}`}>{copy.bookGuide}</Link>
          ) : <button type="button" className="action" disabled>{copy.bookGuide}</button>}
          {!trip && <BookingGuideDrawer />}
        </aside>
      </div>
    </Placeholder>
  );
}
