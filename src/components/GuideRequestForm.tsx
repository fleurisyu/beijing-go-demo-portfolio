import { useState, type FormEvent } from "react";
import { guideRequests } from "@/content/guideRequests";
import { guideLanguages } from "@/lib/matchGuides";
import type { GuideTrip } from "@/lib/guideRequests";
import { useLanguage } from "@/lib/language";
import { placeholder } from "@/lib/placeholder";
import { GuideTripSummary } from "./GuideTripSummary";

export interface VisitorRequestPreview {
  date: string;
  travelers: number;
  language: string;
  fee: string;
  notes: string;
  route: string;
  trip?: GuideTrip;
}

export function GuideRequestForm({ trip, invite, initialDate, onPreview }: {
  trip: GuideTrip | undefined;
  invite?: boolean;
  initialDate?: string;
  onPreview?: (preview: VisitorRequestPreview) => void;
}) {
  const { copy, locale } = useLanguage();
  const labels = guideRequests[locale];
  const action = invite ? "guide_invitation" : "guide_recruitment";
  const [notice, setNotice] = useState("");

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const get = (name: string) => String(fields.get(name) ?? "").trim();
    if (!trip && !get("route")) {
      const route = event.currentTarget.elements.namedItem("route");
      if (route instanceof HTMLTextAreaElement) {
        route.value = "";
        route.reportValidity();
      }
      return;
    }
    if (placeholder(action).code !== "DEMO_PLACEHOLDER") return;
    onPreview?.({
      date: get("date"), travelers: Number(get("travelers")), language: get("language"),
      fee: get("fee"), notes: get("notes"), route: get("route"), ...(trip ? { trip } : {}),
    });
    if (invite) setNotice(labels.inviteDone);
  }

  return (
    <form className="guide-request-form space-y-4" onSubmit={submit}>
      {trip ? <GuideTripSummary trip={trip} /> : (
        <label className="booking-field">
          {labels.requestedRoute}
          <textarea name="route" required maxLength={180} />
        </label>
      )}
      <div className="guide-request-fields">
        <label className="booking-field">
          {labels.startDate}
          <input name="date" type="date" defaultValue={initialDate} required />
        </label>
        <label className="booking-field">
          {labels.travelers}
          <input name="travelers" type="number" min={1} max={99} step={1} defaultValue={trip?.groupSize} required />
        </label>
        <label className="booking-field">
          {labels.language}
          <select name="language" defaultValue="">
            <option value="">{labels.anyLanguage}</option>
            {guideLanguages.map((language) => <option key={language} value={language}>{copy[language]}</option>)}
          </select>
        </label>
        <label className="booking-field">
          {labels.fee}
          <input name="fee" type="number" min={1} max={1_000_000} step={1} />
        </label>
      </div>
      <label className="booking-field">
        {labels.notes}
        <textarea name="notes" maxLength={240} />
      </label>
      <button type="submit" className="action" data-demo-placeholder={action}>
        {invite ? labels.previewInvite : labels.previewRequest}
      </button>
      {notice && <p className="discovery-notice" role="status">{notice}</p>}
    </form>
  );
}
