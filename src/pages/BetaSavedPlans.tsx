import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { RoutePhotos } from "@/components/RoutePhotos";
import { GuideTripSummary } from "@/components/GuideTripSummary";
import { DestinationPicker } from "@/components/ai/DestinationPicker";
import type { Destination } from "@/types";
import { MapCanvas } from "@/components/map/MapCanvas";
import { TravelLegs } from "@/components/map/TravelLegs";
import { betaCopy } from "@/content/beta";
import { isRecord } from "@/lib/ai/planShape";
import { poiById } from "@/lib/aiPlan";
import { useBetaAuth } from "@/lib/betaAuth";
import { tripFromState, type GuideTrip } from "@/lib/guideRequests";
import { fill, useLanguage } from "@/lib/language";
import { Placeholder } from "./Placeholder";

type PlanRow = { id: string; plan_json: unknown; created_at: string };
const pageSize = 20;

function savedTitle(value: unknown): string | undefined {
  return isRecord(value) && typeof value["title"] === "string" && value["title"].trim()
    ? value["title"].trim() : undefined;
}

export function BetaSavedPlans() {
  const { planId } = useParams();
  const auth = useBetaAuth();
  const client = auth?.client;
  const userId = auth?.session?.user.id;
  const { copy, locale } = useLanguage();
  const labels = betaCopy[locale];
  const [rows, setRows] = useState<PlanRow[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [reload, setReload] = useState(0);
  const [page, setPage] = useState(0);


  useEffect(() => {
    if (!client || !userId) return;
    const controller = new AbortController();
    const query = client.from("saved_plans").select("id, plan_json, created_at").eq("user_id", userId);
    const request = planId
      ? query.eq("id", planId)
      : query.order("created_at", { ascending: false }).order("id").range(page * pageSize, (page + 1) * pageSize);
    void request.abortSignal(controller.signal).then(({ data, error }) => {
      if (controller.signal.aborted) return;
      setRows(error ? [] : data);
      setFailed(Boolean(error));
    }, () => {
      if (!controller.signal.aborted) { setRows([]); setFailed(true); }
    });
    return () => controller.abort();
  }, [client, userId, planId, page, reload]);

  const readTrip = (value: unknown): GuideTrip | undefined => isRecord(value)
    ? tripFromState({ guideTrip: { ...(isRecord(value["preferences"]) ? value["preferences"] : {}), days: value["days"] } })
    : undefined;
  const selected = planId ? rows?.find(row => row.id === planId) : undefined;
  const trip = selected ? readTrip(selected.plan_json) : undefined;
  const visible = rows?.slice(0, pageSize);

  function loadPage(next: number) {
    setRows(null);
    setFailed(false);
    setPage(next);
  }

  return (
    <Placeholder title={planId ? labels.savedPlanDetails : labels.savedPlans} note="">
      <div className="booking-actions">
        <Link className="text-action" to={planId ? "/saved-plans" : "/me"}>{planId ? labels.savedPlans : labels.account}</Link>
        {!planId && <Link className="action action-secondary" to="/ai-plan">{copy.startPlan}</Link>}
      </div>
      {failed ? <div className="space-y-2">
        <p className="form-error" role="alert">{labels.planLoadFailed}</p>
        <button type="button" className="action action-secondary" onClick={() => {
          setRows(null); setFailed(false); setReload((value) => value + 1);
        }}>{copy.retry}</button>
      </div> : rows === null ? <p role="status">{copy.loading}</p>
        : planId ? trip ? (
          <SavedTrip key={planId} planId={planId} planJson={selected?.plan_json} trip={trip}
            onRenamed={(title) => setRows((current) => current?.map((row) =>
              row.id === planId ? { ...row, plan_json: { ...(isRecord(row.plan_json) ? row.plan_json : {}), title } } : row
            ) ?? current)} />
        ) : <p>{labels.planUnavailable}</p>
          : visible?.length ? (
            <ul className="space-y-3">
              {visible.map((row) => {
                const saved = readTrip(row.plan_json);
                const first = saved?.days[0]?.items[0];
                const title = savedTitle(row.plan_json) ?? (first && (locale === "zh" ? poiById.get(first.poiId)?.name_cn ?? first.name : first.name));
                return (
                  <li className="order-panel space-y-1" key={row.id}>
                    <Link className="text-action" to={`/saved-plans/${row.id}`}>{title ?? labels.savedPlanDetails}</Link>
                    <p className="text-muted-foreground">
                      {saved && <>{fill(copy.dayCount, saved.days.length)} · </>}
                      <time dateTime={row.created_at}>{new Date(row.created_at).toLocaleString(locale, {
                        dateStyle: "medium", timeStyle: "short",
                      })}</time>
                    </p>
                  </li>
                );
              })}
            </ul>
          ) : <div className="journal-empty"><img src="/images/explorer-clean.jpg" alt="" loading="lazy"/><p>{labels.savedPlansEmpty}</p><Link className="text-action" to="/ai-plan">{copy.startPlan}</Link></div>}
      {!planId && rows && !failed && (page > 0 || rows.length > pageSize) && (
        <div className="booking-actions">
          <button className="action action-secondary" type="button" disabled={page === 0}
            onClick={() => loadPage(page - 1)}>{labels.previousPage}</button>
          <button className="action action-secondary" type="button" disabled={rows.length <= pageSize}
            onClick={() => loadPage(page + 1)}>{labels.nextPage}</button>
        </div>
      )}
    </Placeholder>
  );
}

function SavedTrip({ planId, planJson, trip, onRenamed }: {
  planId: string; planJson: unknown; trip: GuideTrip; onRenamed: (title: string) => void;
}) {
  const { copy, locale } = useLanguage();
  const labels = betaCopy[locale];
  const auth = useBetaAuth();
  const [activeDay, setActiveDay] = useState(0);
  const [origin, setOrigin] = useState<Destination>();
  const [query, setQuery] = useState("");
  const [name, setName] = useState(savedTitle(planJson) ?? "");
  const [renameState, setRenameState] = useState<"idle" | "saving" | "saved" | "error">("idle");

  async function rename() {
    const title = name.trim();
    if (!title || title.length > 40 || !auth?.client || !auth.session?.user.id) {
      setRenameState("error");
      return;
    }
    setRenameState("saving");
    const plan = isRecord(planJson) ? { ...planJson, title } : { title };
    try {
      const { data, error } = await auth.client.from("saved_plans").update({ plan_json: plan })
        .eq("id", planId).eq("user_id", auth.session.user.id).select("id").maybeSingle();
      if (error || data?.id !== planId) {
        setRenameState("error");
        return;
      }
      onRenamed(title);
      setRenameState("saved");
    } catch {
      setRenameState("error");
    }
  }

  return (
    <section className="planner-panel space-y-4">
      <GuideTripSummary trip={trip} title={savedTitle(planJson) ?? copy.itinerary} />
      <details className="account-section">
        <summary>{locale === "zh" ? "修改行程名称" : "Rename itinerary"}</summary>
        <form className="account-section-body booking-field space-y-2" onSubmit={(event) => { event.preventDefault(); void rename(); }}>
        <label>{labels.renamePlan}
          <input className="block mt-1 font-normal" value={name} maxLength={40} disabled={renameState === "saving"}
            placeholder={labels.renamePlaceholder}
            onChange={(event) => { setName(event.target.value); setRenameState("idle"); }} />
        </label>
        <button className="action action-secondary" type="submit"
          disabled={renameState === "saving" || !name.trim() || name.trim() === savedTitle(planJson)}>
          {labels.renameSave}
        </button>
        {renameState === "saved" && <p role="status">{labels.renameSaved}</p>}
        {renameState === "error" && <p role="alert" className="form-error">{labels.renameFailed}</p>}
        </form>
      </details>
      {trip.days.length > 1 && <label className="booking-field">
        {labels.mapDay}
        <select value={activeDay} onChange={(event) => setActiveDay(Number(event.target.value))}>
          {trip.days.map((_, index) => <option key={index} value={index}>{fill(copy.dayLabel, index + 1)}</option>)}
        </select>
      </label>}
      <div>
        <DestinationPicker origin label={locale === "zh" ? "本次出发地" : "Starting point for this visit"} limit={1} query={query} onQuery={setQuery}
          value={origin ? [origin] : []} onChange={places => setOrigin(places[0])} />
      </div>
      {trip.days[activeDay] && <TravelLegs day={trip.days[activeDay]} origin={origin} />}
      <RoutePhotos planId={planId} />
      <MapCanvas days={trip.days} activeDay={activeDay} origin={origin} />
      <Link className="action action-secondary" to="/guide-requests" state={{ guideTrip: trip }}>
        {labels.consultationTitle}
      </Link>
    </section>
  );
}
