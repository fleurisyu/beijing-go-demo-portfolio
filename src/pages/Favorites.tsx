import { Link } from "react-router";
import { FavoriteButton } from "@/components/FavoriteButton";
import { EmptyState, GuideCard, TourCard } from "@/components/ui-kit";
import { useFavorites } from "@/lib/favorites";
import { useLanguage } from "@/lib/language";
import { guides, tours } from "@/mocks";
import { Placeholder } from "./Placeholder";

export function Favorites() {
  const { copy } = useLanguage();
  const favorites = useFavorites();
  const savedTours = tours.filter((tour) => tour.status === "online" && favorites.tours.includes(tour.tour_id));
  const savedGuides = guides.filter((guide) => favorites.guides.includes(guide.guide_id));

  return (
    <Placeholder title={copy.favorites} note={copy.favoriteIntro}>
      <section className="space-y-3">
        <h2 className="card-title">{copy.tours}</h2>
        {savedTours.length ? (
          <div className="card-grid">
            {savedTours.map((tour) => (
              <TourCard key={tour.tour_id} tour={tour} heading="h3" action={
                <div className="space-y-2">
                  <Link className="action" to={`/tour/${tour.tour_id}`}>{copy.viewTour}</Link>
                  <FavoriteButton kind="tours" id={tour.tour_id} />
                </div>
              } />
            ))}
          </div>
        ) : <EmptyState title={copy.noFavoriteTours} hint={copy.favoriteEmptyHint}>
          <Link className="action" to="/tours">{copy.browseTours}</Link>
        </EmptyState>}
      </section>
      <section className="space-y-3">
        <h2 className="card-title">{copy.guides}</h2>
        {savedGuides.length ? (
          <div className="card-grid">
            {savedGuides.map((guide) => (
              <GuideCard key={guide.guide_id} guide={guide} heading="h3" action={
                <div className="space-y-2">
                  <Link className="action" to={`/guide/${guide.guide_id}`}>{copy.viewProfile}</Link>
                  <FavoriteButton kind="guides" id={guide.guide_id} />
                </div>
              } />
            ))}
          </div>
        ) : <EmptyState title={copy.noFavoriteGuides} hint={copy.favoriteEmptyHint}>
          <Link className="action" to="/guides">{copy.browseGuides}</Link>
        </EmptyState>}
      </section>
    </Placeholder>
  );
}
