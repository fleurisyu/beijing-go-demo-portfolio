import { useState, type FormEvent } from "react";
import { Link, useLocation, useParams } from "react-router";
import { GuideTripSummary } from "@/components/GuideTripSummary";
import { betaCopy } from "@/content/beta";
import { guideRequests } from "@/content/guideRequests";
import { useBetaAuth } from "@/lib/betaAuth";
import { useBetaSubmission } from "@/lib/betaSubmission";
import { tripFromState } from "@/lib/guideRequests";
import { fill, useLanguage } from "@/lib/language";
import { guides } from "@/mocks";
import { Placeholder } from "./Placeholder";

export function BetaConsultation() {
  const { guideId } = useParams();
  const { state } = useLocation();
  const { copy, locale } = useLanguage();
  const labels = betaCopy[locale];
  const fields = guideRequests[locale];
  const email = useBetaAuth()?.session?.user.email;
  const { status, submit } = useBetaSubmission();
  const [invalid, setInvalid] = useState(false);
  const trip = tripFromState(state);
  const guide = guideId ? guides.find((option) => option.guide_id === guideId && option.audit_status === "approved") : undefined;

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!email) return;
    const form = new FormData(event.currentTarget);
    const field = (name: string) => String(form.get(name) ?? "").trim();
    const route = field("route");
    const travelers = Number(field("travelers"));
    if ((!trip && !route) || !Number.isInteger(travelers) || travelers < 1 || travelers > 99) {
      setInvalid(true);
      return;
    }
    setInvalid(false);
    await submit({
      table: "guide_requests",
      values: {
        guide_id: guide?.guide_id ?? null,
        contact: email,
        trip_json: { route, date: field("date") || null, travelers, notes: field("notes"), ...(trip ? { itinerary: trip } : {}) },
      },
    });
  }

  const title = guide ? fill(labels.consultationForGuide, guide.nickname) : labels.consultationTitle;
  return (
    <Placeholder title={title} note={labels.consultationHint}>
      {guideId && !guide ? <p role="alert">{fields.selectGuide}</p> : status === "saved" ? (
        <p className="booking-notice" role="status">{labels.consultationSent}</p>
      ) : (
        <form className="planner-panel guide-request-form space-y-4" onSubmit={send} aria-busy={status === "pending"}>
          <fieldset className="space-y-4" disabled={status === "pending"}>
            {trip ? <GuideTripSummary trip={trip} /> : <label className="booking-field">
              {fields.requestedRoute}
              <textarea name="route" required maxLength={180} />
            </label>}
            <div className="guide-request-fields">
              <label className="booking-field">{labels.travelDate}<input name="date" type="date" /></label>
              <label className="booking-field">{fields.travelers}
                <input name="travelers" type="number" min={1} max={99} step={1} defaultValue={trip?.groupSize ?? 1} required />
              </label>
            </div>
            <label className="booking-field">{fields.notes}<textarea name="notes" maxLength={240} /></label>
            <p className="break-words">{labels.replyEmail} <span dir="ltr">{email}</span></p>
            {invalid && <p className="form-error" role="alert">{labels.consultationInvalid}</p>}
            {status === "error" && <p className="form-error" role="alert">{labels.submissionFailed}</p>}
            <button type="submit" className="action" disabled={!email}>
              {status === "pending" ? labels.submitting : labels.submitConsultation}
            </button>
          </fieldset>
        </form>
      )}
      <Link to="/guides" state={state} className="text-action">{copy.browseGuides}</Link>
    </Placeholder>
  );
}
