import { Link, useLocation, useSearchParams } from "react-router";
import { DiscoveryFilters, FilterSelect } from "@/components/DiscoveryFilters";
import { EmptyState, TourCard } from "@/components/ui-kit";
import { specialties } from "@/lib/aiPlan";
import { addParam } from "@/lib/discovery";
import { fill, useLanguage } from "@/lib/language";
import { tours } from "@/mocks";
import { tourInfo } from "@/mocks/discovery";
import { Placeholder } from "./Placeholder";

const durations = ["half_day", "one_day", "multi_day"] as const;
const groups = ["solo", "couple", "family", "smallGroup"] as const;
const budgets = ["low", "medium", "high"] as const;

export function Tours() {
  const { copy } = useLanguage();
  const [params, setParams] = useSearchParams();
  const { state } = useLocation();
  const missing = Boolean(state && typeof state === "object" && "tourMissing" in state);
  const theme = specialties.find((option) => option === params.get("theme")) ?? "";
  const duration = durations.find((option) => option === params.get("duration")) ?? "";
  const group = groups.find((option) => option === params.get("group")) ?? "";
  const budget = budgets.find((option) => option === params.get("budget")) ?? "";
  const options = (values: readonly (keyof typeof copy)[]) =>
    values.map((value) => ({ value, label: copy[value] }));
  const visible = tours.filter((tour) => {
    const detail = tourInfo(tour.tour_id);
    return tour.status === "online"
      && (!theme || tour.theme === theme)
      && (!duration || tour.duration === duration)
      && (!group || detail?.groups.includes(group))
      && (!budget || detail?.budget === budget);
  });

  function filter(key: string, value: string) {
    const next = new URLSearchParams(params);
    addParam(next, key, value);
    setParams(next, { replace: true });
  }

  function clear() {
    setParams({}, { replace: true });
  }

  return (
    <Placeholder title={copy.tours} note={copy.sampleTours}>
      {missing && <p className="discovery-notice" role="status">{copy.tourMissing}</p>}
      <div className="discovery-layout">
        <DiscoveryFilters count={[theme, duration, group, budget].filter(Boolean).length}>
          <FilterSelect label={copy.theme} value={theme} options={options(specialties)}
            onChange={(value) => filter("theme", value)} />
          <FilterSelect label={copy.duration} value={duration} options={options(durations)}
            onChange={(value) => filter("duration", value)} />
          <FilterSelect label={copy.groupSize} value={group} options={options(groups)}
            onChange={(value) => filter("group", value)} />
          <FilterSelect label={copy.budget} value={budget} options={options(budgets)}
            onChange={(value) => filter("budget", value)} />
          <button type="button" className="action action-secondary" onClick={clear}
            disabled={!theme && !duration && !group && !budget}>{copy.clearFilters}</button>
        </DiscoveryFilters>
        <section className="discovery-results">
          <p className="text-muted-foreground" role="status">{fill(copy.matches, visible.length)}</p>
          {visible.length ? (
            <div className="discovery-grid">
              {visible.map((tour) => (
                <TourCard key={tour.tour_id} tour={tour} action={
                  <Link className="action action-secondary" to={`/tour/${tour.tour_id}`}>{copy.viewTour}</Link>
                } />
              ))}
            </div>
          ) : (
            <EmptyState title={copy.noTours} hint={copy.filterEmptyHint}>
              <button type="button" className="action" onClick={clear}>{copy.clearFilters}</button>
            </EmptyState>
          )}
        </section>
      </div>
    </Placeholder>
  );
}
