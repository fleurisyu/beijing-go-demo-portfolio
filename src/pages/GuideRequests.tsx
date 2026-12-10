import { useState, type FormEvent } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router";
import { GuideRequestForm, type VisitorRequestPreview } from "@/components/GuideRequestForm";
import { GuideTripSummary } from "@/components/GuideTripSummary";
import { RoleGate } from "@/components/RoleGate";
import { EmptyState, Tag } from "@/components/ui-kit";
import { guideRequests } from "@/content/guideRequests";
import { useDemoSession } from "@/lib/demoSession";
import { displayDate, renminbi } from "@/lib/discovery";
import { tripFromState } from "@/lib/guideRequests";
import { fill, localize, useLanguage } from "@/lib/language";
import { placeholder } from "@/lib/placeholder";
import { useRole } from "@/lib/role";
import { guideOfferPreviewKey, guideRequestPreviewKey, readPreference, writePreference } from "@/lib/storage";
import { guides } from "@/mocks";
import { sampleDate } from "@/mocks/discovery";
import { Placeholder } from "./Placeholder";
import "@/styles/guideRequests.css";

interface GuideOfferPreview {
  name: string;
  date: string;
  start: string;
  end: string;
  route: string;
}

function readPreview<T>(key: string): T | null {
  try {
    const value = readPreference(key);
    return value ? JSON.parse(value) as T : null;
  } catch {
    return null;
  }
}

export function GuideRequests() {
  const { locale } = useLanguage();
  const { role } = useRole();
  const labels = guideRequests[locale];
  const [params] = useSearchParams();
  const { state } = useLocation();
  const trip = tripFromState(state);
  const tab = params.get("tab") ?? (role === "guide" ? "guides" : "travellers");
  const showGuides = tab === "guides";
  const isGuide = role === "guide";
  const canPublish = showGuides === isGuide;
  const title = isGuide ? (showGuides ? labels.guideBoard : labels.visitorBoard) : labels.board;
  const note = isGuide ? (showGuides ? labels.workbenchAvailability : labels.workbenchRequests) : labels.boardNote;
  const [request, setRequest] = useState(() => readPreview<VisitorRequestPreview>(guideRequestPreviewKey));
  const [offer, setOffer] = useState(() => readPreview<GuideOfferPreview>(guideOfferPreviewKey));
  const [saved, setSaved] = useState<boolean | null>(null);

  function previewRequest(entry: VisitorRequestPreview) {
    setRequest(entry);
    setSaved(writePreference(guideRequestPreviewKey, JSON.stringify(entry)));
  }

  function previewOffer(entry: GuideOfferPreview) {
    setOffer(entry);
    setSaved(writePreference(guideOfferPreviewKey, JSON.stringify(entry)));
  }

  return (
    <Placeholder title={title} note={note} headingClassName={isGuide ? "guide-workspace-heading" : undefined}>
      {!isGuide && (
        <nav className="guide-request-tabs" aria-label={labels.board}>
          <Link to="?tab=travellers" state={state} aria-current={!showGuides ? "page" : undefined}
            onClick={() => setSaved(null)}>{labels.visitorBoard}</Link>
          <Link to="?tab=guides" state={state} aria-current={showGuides ? "page" : undefined}
            onClick={() => setSaved(null)}>{labels.guideBoard}</Link>
        </nav>
      )}
      {showGuides ? (
        <div className={canPublish ? "guide-request-layout" : "guide-request-feed"}>
          {canPublish && (
            <section className="planner-panel space-y-4">
              <h2 className="card-title">{labels.createOffer}</h2>
              <GuideOfferForm onPreview={previewOffer} />
              {saved !== null && <p role="status">{saved ? labels.boardDone : labels.saveFailed}</p>}
            </section>
          )}
          <section className="planner-panel space-y-4">
            <h2 className="card-title">{isGuide ? labels.offerPreviews : labels.guideBoard}</h2>
            <ul className="guide-request-list">
              {offer && <li><OfferEntry offer={offer} /></li>}
              <li>
                <OfferEntry sample offer={{ name: "Lina", date: sampleDate(2), start: "09:00", end: "13:00", route: labels.sampleOffer }} />
                {!isGuide && <Link className="text-action" to="/guide/g-01" state={state}>{labels.findGuide}</Link>}
              </li>
            </ul>
          </section>
        </div>
      ) : (
        <div className={canPublish ? "guide-request-layout" : "guide-request-feed"}>
          {canPublish && (
            <section className="planner-panel space-y-4">
              <h2 className="card-title">{labels.createRequest}</h2>
              <GuideRequestForm trip={trip} onPreview={previewRequest} />
              {saved !== null && <p role="status">{saved ? labels.boardDone : labels.saveFailed}</p>}
            </section>
          )}
          <section className="planner-panel space-y-4">
            <h2 className="card-title">{isGuide ? labels.openRequests : labels.visitorBoard}</h2>
            <ul className="guide-request-list">
              {request && <li><RequestEntry entry={request} /></li>}
              <li><RequestEntry sample entry={{
                date: sampleDate(2), travelers: 2, language: "en", fee: "", notes: "", route: labels.sampleRequest,
              }} /></li>
            </ul>
          </section>
        </div>
      )}
    </Placeholder>
  );
}

function GuideOfferForm({ onPreview }: { onPreview: (entry: GuideOfferPreview) => void }) {
  const { locale } = useLanguage();
  const { profile } = useDemoSession();
  const labels = guideRequests[locale];
  const [invalidTime, setInvalidTime] = useState(false);

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const get = (key: string) => String(fields.get(key) ?? "").trim();
    const start = get("start");
    const end = get("end");
    setInvalidTime(end <= start);
    if (end <= start) {
      const endInput = event.currentTarget.elements.namedItem("end");
      if (endInput instanceof HTMLInputElement) endInput.focus();
      return;
    }
    for (const key of ["name", "route"]) {
      if (get(key)) continue;
      const field = event.currentTarget.elements.namedItem(key);
      if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) {
        field.value = "";
        field.reportValidity();
      }
      return;
    }
    if (placeholder("guide_availability").code === "DEMO_PLACEHOLDER") {
      onPreview({ name: get("name"), date: get("date"), start, end, route: get("route") });
    }
  }

  return (
    <form className="guide-request-form space-y-4" onSubmit={submit}>
      <div className="guide-request-fields">
        <label className="booking-field">{labels.guideName}
          <input name="name" required maxLength={40} defaultValue={profile?.nickname} />
        </label>
        <label className="booking-field">{labels.availableDate}<input name="date" type="date" required /></label>
        <label className="booking-field">{labels.availableFrom}<input name="start" type="time" required /></label>
        <label className="booking-field">{labels.availableUntil}
          <input name="end" type="time" required aria-invalid={invalidTime} />
        </label>
      </div>
      {invalidTime && <p className="form-error" role="alert">{labels.invalidTime}</p>}
      <label className="booking-field">{labels.offeredRoute}<textarea name="route" required maxLength={180} /></label>
      <button className="action" type="submit" data-demo-placeholder="guide_availability">{labels.previewOffer}</button>
    </form>
  );
}

function RequestEntry({ entry, sample = false }: { entry: VisitorRequestPreview; sample?: boolean }) {
  const { copy, locale } = useLanguage();
  const { role } = useRole();
  const labels = guideRequests[locale];
  const [applied, setApplied] = useState(false);

  return (
    <article className="space-y-2">
      <div className="guide-request-entry-header">
        <h3 className="card-title">{labels.travelerName}</h3>
        <Tag>{sample ? labels.sample : labels.localPreview}</Tag>
      </div>
      <p>{displayDate(locale, entry.date)} · {fill(labels.tripGroup, entry.travelers)}</p>
      {entry.language && <p>{copy.languagesLabel} · {localize(copy, entry.language)}</p>}
      {entry.fee && <p>{labels.fee} · {renminbi(locale, Number(entry.fee))}</p>}
      {entry.trip ? <GuideTripSummary trip={entry.trip} /> : <p>{entry.route}</p>}
      {entry.notes && <p>{entry.notes}</p>}
      {role === "guide" && <button type="button" className="action action-secondary" data-demo-placeholder="guide_application"
        onClick={() => setApplied(placeholder("guide_application").code === "DEMO_PLACEHOLDER")}>{labels.apply}</button>}
      {applied && role === "guide" && <p role="status">{labels.applyDone}</p>}
    </article>
  );
}

function OfferEntry({ offer, sample = false }: { offer: GuideOfferPreview; sample?: boolean }) {
  const { locale } = useLanguage();
  const labels = guideRequests[locale];
  return (
    <article className="space-y-2">
      <div className="guide-request-entry-header">
        <h3 className="card-title">{offer.name}</h3>
        <Tag>{sample ? labels.sample : labels.localPreview}</Tag>
      </div>
      <p>{displayDate(locale, offer.date)} · {offer.start}–{offer.end}</p>
      <p>{offer.route}</p>
    </article>
  );
}

export function GuideInvitation() {
  const { locale } = useLanguage();
  const labels = guideRequests[locale];
  const { guideId } = useParams();
  const [params] = useSearchParams();
  const { state } = useLocation();
  const trip = tripFromState(state);
  const guide = guides.find((item) => item.guide_id === guideId && item.audit_status === "approved");
  const date = params.get("date");
  const plannedDate = date && guide?.availability.includes(date) ? date : guide?.availability[0];

  return (
    <Placeholder title={guide ? fill(labels.inviteTitle, guide.nickname) : labels.invite} note={labels.inviteNote}>
      {!trip ? (
        <EmptyState title={labels.attachedTrip} hint={labels.tripRequired}>
          <Link to="/ai-plan" className="action">{labels.chooseTrip}</Link>
        </EmptyState>
      ) : !guide ? (
        <EmptyState title={labels.guideUnavailable} hint={labels.selectGuide}>
          <Link to="/guides" state={state} className="action">{labels.backToGuides}</Link>
        </EmptyState>
      ) : (
        <>
          <Link to="/guides" state={state} className="text-action">{labels.backToGuides}</Link>
          <section className="planner-panel">
            <RoleGate expected="visitor">
              <GuideRequestForm trip={trip} invite {...(plannedDate ? { initialDate: plannedDate } : {})} />
            </RoleGate>
          </section>
        </>
      )}
    </Placeholder>
  );
}
