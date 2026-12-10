import { PublicHome } from "./PublicHome";
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { EmptyState, GuideCard, TourCard } from "@/components/ui-kit";
import { ResetDemo } from "@/components/ResetDemo";
import { BookingGuideDrawer } from "@/components/BookingGuideDrawer";
import { useLanguage } from "@/lib/language";
import { betaEnabled } from "@/lib/betaConfig";
import { guides, tours } from "@/mocks";
import { usePageTitle } from "./Placeholder";

export function Home() {
  const { copy, locale } = useLanguage();
  const navigate = useNavigate();
  const [query, setQuery] = useState("");
  const recommendedTours = tours.filter((tour) => tour.status === "online").slice(0, 3);
  const recommendedGuides = guides.filter((guide) => guide.audit_status === "approved").slice(0, 3);
  usePageTitle(copy.home);

  function search(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = query.trim();
    void navigate(trimmed ? `/guides?${new URLSearchParams({ q: trimmed })}` : "/guides");
  }

  return (
    <div className="home-page">
      {betaEnabled ? <PublicHome member /> : <section className="home-hero">
        <div className="home-hero-copy">
          <h1>{betaEnabled && locale === "zh"
            ? copy.homeTitle.split("，").map(part => <span className="hero-phrase" key={part}>{part}</span>)
            : copy.homeTitle}</h1>
          {!betaEnabled && <p>{copy.homeIntro}</p>}
          <div className="home-actions">
            <Link className="action" to="/ai-plan">{copy.startPlan}</Link>
            <Link className="action action-secondary" to="/tours">{copy.browseTours}</Link>
            <Link className="action action-secondary" to="/guides">{copy.browseGuides}</Link>
          </div>
          {!betaEnabled && <p className="hero-notice">{copy.homeDisclaimer}</p>}
        </div>
        <div className="hero-landscape" aria-hidden="true" />
      </section>}

      <form className="guide-search" onSubmit={search} role="search">
        <label htmlFor="guide-search">{copy.searchGuides}</label>
        <div className="search-controls">
          <input id="guide-search" type="search" autoComplete="off" value={query}
            placeholder={copy.searchPlaceholder} onChange={(event) => setQuery(event.target.value)} />
          <button className="action" type="submit">{copy.search}</button>
        </div>
      </form>

      <section className="home-recommendations" aria-labelledby="featured-tours">
        <div className="section-heading">
          <h2 id="featured-tours">{copy.featuredTours}</h2>
          <Link to="/tours" className="text-action">{copy.browseTours}</Link>
        </div>
        {recommendedTours.length ? (
          <div className="card-grid">
            {recommendedTours.map((tour) => (
              <TourCard key={tour.tour_id} tour={tour} heading="h3" action={
                <Link className="action action-secondary" to={`/tour/${tour.tour_id}`}>{copy.viewTour}</Link>
              } />
            ))}
          </div>
        ) : <EmptyState title={copy.noTours} hint={copy.emptyHint} />}
      </section>

      <section className="home-recommendations" aria-labelledby="featured-guides">
        <div className="section-heading">
          <h2 id="featured-guides">{copy.featuredGuides}</h2>
          <Link to="/guides" className="text-action">{copy.browseGuides}</Link>
        </div>
        {recommendedGuides.length ? (
          <div className="card-grid">
            {recommendedGuides.map((guide) => (
              <GuideCard key={guide.guide_id} guide={guide} heading="h3" action={
                <Link className="action action-secondary" to={`/guide/${guide.guide_id}`}>{copy.viewProfile}</Link>
              } />
            ))}
          </div>
        ) : <EmptyState title={copy.noGuides} hint={copy.emptyHint} />}
      </section>

      <div className="booking-actions"><BookingGuideDrawer /></div>
      <ResetDemo />
    </div>
  );
}
