import { Link, useLocation, useSearchParams } from "react-router";
import { DiscoveryFilters, FilterOptions, FilterSelect } from "@/components/DiscoveryFilters";
import { GuideTripSummary } from "@/components/GuideTripSummary";
import { PublicGuideCard, usePublicGuides } from "@/components/guides/PublicGuides";
import { EmptyState, GuideCard } from "@/components/ui-kit";
import { guideRequests } from "@/content/guideRequests";
import { betaCopy } from "@/content/beta";
import { betaEnabled } from "@/lib/betaConfig";
import { specialties } from "@/lib/aiPlan";
import { addParam, displayDate } from "@/lib/discovery";
import { coveredStops, tripFromState } from "@/lib/guideRequests";
import { fill, useLanguage } from "@/lib/language";
import { guideLanguages, guideSorts, matchesGuides } from "@/lib/matchGuides";
import { guides, tours } from "@/mocks";
import { useOrders } from "@/lib/orders";
import { guideReviewSummary, useReviews } from "@/lib/reviews";
import { sampleDate } from "@/mocks/discovery";
import { Placeholder } from "./Placeholder";

export function Guides() {
  const { copy, locale } = useLanguage();
  const { state } = useLocation();
  const trip = tripFromState(state);
  const requestCopy = guideRequests[locale];
  const [params, setParams] = useSearchParams();
  const query = params.get("q")?.trim() ?? "";
  const date = params.get("date") ?? "";
  const selectedLanguages = guideLanguages.filter((option) => params.getAll("language").includes(option));
  const selectedSpecialties = specialties.filter((option) => params.getAll("specialty").includes(option));
  const sort = guideSorts.find((option) => option === params.get("sort")) ?? "recommended";
  const tour = tours.find((item) => item.tour_id === params.get("tourId"));
  const reviews = useReviews();
  const orders = useOrders();
  const publicGuides = usePublicGuides() ?? [];
  const profiles = guides.map((guide) => ({ ...guide, ...guideReviewSummary(guide, reviews) }));
  const visible = matchesGuides(profiles, {
    query, languages: selectedLanguages, specialties: selectedSpecialties, date, sort,
  }, orders);
  if (trip && sort === "recommended") {
    visible.sort((first, second) => coveredStops(second, trip) - coveredStops(first, trip));
  }

  function filter(key: string, value: string) {
    const next = new URLSearchParams(params);
    addParam(next, key, value);
    setParams(next, { replace: true, state });
  }

  function toggle(key: string, value: string) {
    const next = new URLSearchParams(params);
    const current = next.getAll(key);
    next.delete(key);
    const values = current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
    values.forEach((item) => next.append(key, item));
    setParams(next, { replace: true, state });
  }

  function clear() {
    setParams({}, { replace: true, state });
  }

  const options = (values: readonly (keyof typeof copy)[]) =>
    values.map((value) => ({ value, label: copy[value] }));
  const handoff = new URLSearchParams();
  addParam(handoff, "date", date);
  addParam(handoff, "tourId", tour?.tour_id ?? "");
  const suffix = handoff.size ? `?${handoff}` : "";
  const notice = state && typeof state === "object"
    ? "guideMissing" in state ? copy.guideMissing : "guideRequired" in state ? copy.noGuide : ""
    : "";
  const hasFilters = Boolean(query || date || tour || selectedLanguages.length || selectedSpecialties.length || sort !== "recommended");

  return (
    <Placeholder title={copy.guides} note={copy.guideDisclaimer}>
      <Link className="text-action" to="/guide-requests" state={state}>
        {betaEnabled ? betaCopy[locale].consultationTitle : requestCopy.openBoard}
      </Link>
      {trip && (
        <div className="space-y-2">
          <p>{requestCopy.selectGuide}</p>
          <GuideTripSummary trip={trip} />
        </div>
      )}
      {notice && <p className="discovery-notice" role="status">{notice}</p>}
      {tour && <p className="discovery-notice">
        {fill(copy.relatedTour, locale === "zh" ? tour.title_cn : tour.title_en)}
      </p>}
      <div className="discovery-layout">
        <DiscoveryFilters count={selectedLanguages.length + selectedSpecialties.length +
          [query, date, tour, sort !== "recommended"].filter(Boolean).length}>
          {query && (
            <div className="active-search">
              <p>{query}</p>
              <button type="button" className="action action-secondary" onClick={() => filter("q", "")}>
                {copy.clearSearch}
              </button>
            </div>
          )}
          <FilterOptions label={copy.languagesLabel} options={options(guideLanguages)}
            selected={selectedLanguages} toggle={(value) => toggle("language", value)} />
          <FilterOptions label={copy.specialtiesLabel} options={options(specialties)}
            selected={selectedSpecialties} toggle={(value) => toggle("specialty", value)} />
          <label className="filter-field">
            <span>{copy.searchByDate}</span>
            <input type="date" value={date} onChange={(event) => filter("date", event.target.value)}
              aria-describedby="sample-filter-date" />
          </label>
          <p id="sample-filter-date" className="text-muted-foreground">
            {fill(copy.availableHint, displayDate(locale, sampleDate(2)))}
          </p>
          <FilterSelect label={copy.sortBy} value={sort} options={options(guideSorts)}
            onChange={(value) => filter("sort", value)} includeAll={false} />
          <button type="button" className="action action-secondary" onClick={clear} disabled={!hasFilters}>
            {copy.clearFilters}
          </button>
        </DiscoveryFilters>
        <section className="discovery-results">
          <p className="text-muted-foreground" role="status">{fill(copy.matches, visible.length + publicGuides.length)}</p>
          {visible.length + publicGuides.length ? (
            <div className="discovery-grid">
              {publicGuides.map((guide) => (
                <PublicGuideCard key={guide.id} guide={guide} />
              ))}
              {visible.map((guide) => (
                <GuideCard key={guide.guide_id} guide={guide} action={
                  <div className="space-y-2">
                    {trip && <p>{fill(requestCopy.matchCount, coveredStops(guide, trip))}</p>}
                    <div className="guide-invitation-actions">
                      <Link className="action action-secondary" to={`/guide/${guide.guide_id}${suffix}`} state={state}>
                        {copy.viewProfile}
                      </Link>
                      {trip && <Link className="action" to={`/guide-requests/invite/${guide.guide_id}${suffix}`} state={state}>
                        {betaEnabled ? betaCopy[locale].consultationTitle : fill(requestCopy.inviteTitle, guide.nickname)}
                      </Link>}
                    </div>
                  </div>
                } />
              ))}
            </div>
          ) : (
            <EmptyState title={copy.noGuides} hint={copy.filterEmptyHint}>
              <button type="button" className="action" onClick={clear}>{copy.clearFilters}</button>
            </EmptyState>
          )}
        </section>
      </div>
    </Placeholder>
  );
}
