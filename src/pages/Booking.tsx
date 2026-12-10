import { useEffect, useRef, useState, type FocusEvent, type FormEvent } from "react";
import { Navigate, useNavigate, useParams, useSearchParams } from "react-router";
import { BookingFields } from "@/components/BookingFields";
import { StepBar } from "@/components/ui-kit";
import { bookingId, childCount, useBookingDraft, validateBooking, type BookingDraft, type BookingErrors, type BookingField } from "@/lib/booking";
import { fill, useLanguage } from "@/lib/language";
import { dateForGuide } from "@/lib/matchGuides";
import { createOrder, useOrders } from "@/lib/orders";
import { bookingPrice, maskedDocument } from "@/lib/pricing";
import { useRole } from "@/lib/role";
import { guides, tours } from "@/mocks";
import type { Guide } from "@/types";
import { Placeholder } from "./Placeholder";

export function Booking() {
  const { guideId } = useParams();
  const guide = guides.find((item) => item.guide_id === guideId);
  if (!guide) {
    return <Navigate to="/guides" replace state={guideId ? { guideMissing: true } : { guideRequired: true }} />;
  }
  if (guide.audit_status !== "approved") return <Navigate to={`/guide/${guide.guide_id}`} replace />;
  return <BookingWizard initialGuide={guide} />;
}

function BookingWizard({ initialGuide }: { initialGuide: Guide }) {
  const { copy } = useLanguage();
  const { role } = useRole();
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const orders = useOrders();
  const { draft: storedDraft, setDraft } = useBookingDraft();
  const [errors, setErrors] = useState<BookingErrors>({});
  const [failure, setFailure] = useState<"storageFailed" | "unavailableSlot" | "guideNotBookable" | "staleOrder" | null>(null);
  const [busy, setBusy] = useState(false);
  const timer = useRef<number | null>(null);
  const inFlight = useRef(false);
  const mounted = useRef(false);
  const form = useRef<HTMLFormElement>(null);
  const stepHeading = useRef<HTMLHeadingElement>(null);
  const [orderId] = useState(bookingId);
  const initialTour = tours.find((tour) => tour.tour_id === params.get("tourId"))?.tour_id ?? "";
  const initialDate = dateForGuide(initialGuide, params.get("date"));
  const initialDuration = params.get("rate") === "day" ? "one_day" : "two_hours";
  const entry = [initialGuide.guide_id, initialTour, initialDate, initialDuration].join("|");

  const starter: BookingDraft = {
    entry, orderId, guideId: initialGuide.guide_id, tourId: initialTour, destination: "",
    date: initialDate || initialGuide.availability[0] || "", time: "",
    duration: initialDuration, adults: "1", children: "0", childAges: [],
    name: "", gender: "prefer_not_to_say", age: "", contact: "", emergency: "",
    languages: [], passport: "", photo: null, wantsInsurance: false, insurance: "none",
    minors: false, payment: "demo_card", consent: false, step: 0,
  };
  const draft = storedDraft?.entry === entry ? storedDraft : starter;
  const guide = guides.find((item) => item.guide_id === draft.guideId) ?? initialGuide;
  const labels = [copy.trip, copy.travelers, copy.documents, copy.insurance, copy.confirm];
  const last = draft.step === labels.length - 1;

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      if (timer.current !== null) window.clearTimeout(timer.current);
    };
  }, []);

  function update(values: Partial<BookingDraft>) {
    setDraft((current) => ({ ...(current?.entry === entry ? current : starter), ...values }));
  }

  function blur(event: FocusEvent<HTMLFormElement>) {
    const fieldset = event.target.closest<HTMLElement>("[data-field]");
    const next = event.relatedTarget;
    if (!fieldset || (next instanceof Node && fieldset.contains(next))) return;
    const field = fieldset.dataset["field"] as BookingField | undefined;
    if (!field) return;
    const message = validateBooking(draft, draft.step, orders)[field];
    setErrors((current) => {
      const updated = { ...current };
      if (message) updated[field] = message;
      else delete updated[field];
      return updated;
    });
  }

  function focusField(fields: BookingErrors) {
    const key = Object.keys(fields)[0];
    if (!key) return;
    window.requestAnimationFrame(() => {
      const group = form.current?.querySelector(`[data-field="${key}"]`);
      const input = group?.querySelector<HTMLElement>("input:not(:disabled), select:not(:disabled), button:not(:disabled)");
      input?.focus();
      group?.scrollIntoView({ block: "center" });
    });
  }

  function move(step: number) {
    update({ step });
    setErrors({});
    setFailure(null);
    window.requestAnimationFrame(() => stepHeading.current?.focus());
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;
    for (let step = last ? 0 : draft.step; step <= draft.step; step += 1) {
      const next = validateBooking(draft, step, orders);
      if (Object.keys(next).length) {
        if (step !== draft.step) update({ step });
        setErrors(next);
        focusField(next);
        return;
      }
    }
    if (!last) {
      move(draft.step + 1);
      return;
    }
    if (role !== "visitor") return;

    const insurancePlan = draft.wantsInsurance ? draft.insurance : "none";
    const tour = tours.find((item) => item.tour_id === draft.tourId);
    const children = childCount(draft);
    const price = bookingPrice(guide, draft.duration, insurancePlan, Number(draft.adults) + children);

    inFlight.current = true;
    setBusy(true);
    setFailure(null);
    timer.current = window.setTimeout(async () => {
      timer.current = null;
      const result = await createOrder({
        order_id: draft.orderId, guest_id: "guest-demo-01", guide_id: guide.guide_id,
        ...(tour ? { tour_id: tour.tour_id } : {}),
        poi_ids: tour ? tour.itinerary.map((item) => item.poi_id) : [draft.destination],
        service_date: draft.date, time_slot: draft.time, service_duration: draft.duration,
        adults_count: Number(draft.adults), children_count: children,
        children_ages: draft.childAges.slice(0, children).map(Number),
        guest_contact: "alex@example.com",
        ...price, paymentMethod: draft.payment, docMasked: maskedDocument, insurancePlan,
      });
      inFlight.current = false;
      if (!mounted.current) return;
      setBusy(false);
      if (!result.ok) {
        setFailure(result.error);
        if (result.error === "unavailableSlot") {
          update({ step: 0, time: "" });
          const next: BookingErrors = { time: "slotError" };
          setErrors(next);
          focusField(next);
        }
        return;
      }

      setDraft(null);
      void navigate(`/order/${result.order.order_id}`, { replace: true, state: { created: true } });
    }, 1200);
  }

  return (
    <Placeholder title={copy.booking} note={copy.bookingIntro}>
      <div className="booking-page">
        <StepBar steps={labels} current={draft.step} />
        <form ref={form} className="booking-form" onSubmit={submit} onBlur={blur} noValidate>
          <header className="booking-step-heading">
            <h2 ref={stepHeading} tabIndex={-1} className="card-title">{labels[draft.step]}</h2>
            <p>{fill(copy.stepOf, draft.step + 1)}</p>
          </header>
          <p className="text-muted-foreground">{copy.sampleBookingWarning}</p>
          {Object.keys(errors).length > 0 && <p className="form-error" role="alert">{copy.fieldErrors}</p>}
          {failure && <p className="form-error" role="alert">{copy[failure]}</p>}
          <fieldset disabled={busy}>
            <BookingFields step={draft.step} draft={draft} update={update} guide={guide}
              orders={orders} errors={errors} demoVisitor={role === "visitor"} />
          </fieldset>
          <div className="booking-actions">
            {draft.step > 0 && <button type="button" className="action action-secondary"
              disabled={busy} onClick={() => move(draft.step - 1)}>{copy.previous}</button>}
            <button type="submit" className="action"
              disabled={busy || (last && (!draft.consent || role !== "visitor"))}>
              {busy && <span className="booking-spinner" aria-hidden="true" />}
              {busy ? copy.paying : last ? copy.confirmPay : copy.nextStep}
            </button>
          </div>
        </form>
      </div>
    </Placeholder>
  );
}
