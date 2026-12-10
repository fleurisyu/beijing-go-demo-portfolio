import { useEffect, useState, type ReactNode } from "react";
import { fill, localize, useLanguage } from "@/lib/language";
import { demoDeposit } from "@/lib/cancellation";
import { renminbi, displayDate } from "@/lib/discovery";
import { ageRanges, canPickTime, childCount, genders, sampleTraveler, supportedPhoto, type BookingDraft, type BookingErrors, type BookingField } from "@/lib/booking";
import { bookingPrice, availableStarts, demoPlans, durations, maskedDocument } from "@/lib/pricing";
import { guides, tours } from "@/mocks";
import { pois } from "@/mocks/pois";
import type { Guide, Order } from "@/types";
import { PriceSummary } from "./ui-kit";
import { UserCenterLink } from "./UserCenterLink";

type Props = {
  step: number;
  draft: BookingDraft;
  update: (changes: Partial<BookingDraft>) => void;
  guide: Guide;
  orders: Order[];
  errors: BookingErrors;
  demoVisitor: boolean;
};

function Field({ field, label, error, children }: {
  field: BookingField; label: string; error: string; children: ReactNode;
}) {
  return (
    <fieldset data-field={field} className="booking-field" aria-describedby={error ? `error-${field}` : undefined}>
      <legend>{label}</legend>
      {children}
      {error && <p id={`error-${field}`} className="form-error">{error}</p>}
    </fieldset>
  );
}

const languages = ["en", "ja", "ko", "mandarin"] as const;

export function BookingFields({ step, draft, update, guide, orders, errors, demoVisitor }: Props) {
  const { copy, locale } = useLanguage();
  const error = (field: BookingField) => {
    const key = errors[field];
    return key ? copy[key] : "";
  };
  const invalid = (field: BookingField) => Boolean(errors[field]);
  const selectedTour = tours.find((tour) => tour.tour_id === draft.tourId);
  const destination = pois.find((poi) => poi.poi_id === draft.destination);
  const place = selectedTour ? (locale === "zh" ? selectedTour.title_cn : selectedTour.title_en)
    : destination ? (locale === "zh" ? destination.name_cn : destination.name_en) : "";
  const plan = draft.wantsInsurance ? draft.insurance : "none";
  const price = bookingPrice(guide, draft.duration, plan, Number(draft.adults) + childCount(draft));

  function selectGuide(guideId: string) {
    const selected = guides.find((item) => item.guide_id === guideId);
    update({ guideId, date: selected?.availability[0] ?? "", time: "" });
  }

  if (step === 0) {
    const slots = availableStarts(draft.duration);
    const openSlots = slots.some((slot) => canPickTime(draft, slot, orders));
    return (
      <div className="booking-fields">
        <Field field="guide" label={copy.selectedGuide} error={error("guide")}>
          <select aria-label={copy.selectedGuide} value={draft.guideId} aria-invalid={invalid("guide")}
            onChange={(event) => selectGuide(event.target.value)}>
            {guides.filter((item) => item.audit_status === "approved").map((item) => (
              <option key={item.guide_id} value={item.guide_id}>{item.nickname}</option>
            ))}
          </select>
        </Field>
        <Field field="date" label={copy.serviceDate} error={error("date")}>
          <select aria-label={copy.serviceDate} value={draft.date} aria-invalid={invalid("date")}
            onChange={(event) => update({ date: event.target.value, time: "" })}>
            <option value="">{copy.chooseDate}</option>
            {guide.availability.map((date) => <option key={date} value={date}>{displayDate(locale, date)}</option>)}
          </select>
        </Field>
        <label className="booking-field">
          <span>{copy.serviceDuration}</span>
          <select value={draft.duration} onChange={(event) => {
            const duration = durations.find((item) => item === event.target.value);
            if (duration) update({ duration, time: "" });
          }}>
            {durations.map((duration) => <option key={duration} value={duration}>{copy[duration]}</option>)}
          </select>
        </label>
        <Field field="time" label={copy.startTime} error={error("time")}>
          <select aria-label={copy.startTime} value={draft.time} aria-invalid={invalid("time")}
            onChange={(event) => update({ time: event.target.value })}>
            <option value="">{copy.chooseTime}</option>
            {slots.map((slot) => <option key={slot} value={slot}
              disabled={!canPickTime(draft, slot, orders)}>{slot}</option>)}
          </select>
          {!openSlots && <p className="text-muted-foreground">{copy.remainingSlots}</p>}
        </Field>
        <Field field="destination" label={copy.destination} error={error("destination")}>
          <select aria-label={copy.selectedTour} value={draft.tourId}
            onChange={(event) => update({ tourId: event.target.value })}>
            <option value="">{copy.noTour}</option>
            {tours.map((tour) => <option key={tour.tour_id} value={tour.tour_id}>
              {locale === "zh" ? tour.title_cn : tour.title_en}
            </option>)}
          </select>
          {!draft.tourId && (
            <select aria-label={copy.chooseDestination} aria-invalid={invalid("destination")}
              value={draft.destination} onChange={(event) => update({ destination: event.target.value })}>
              <option value="">{copy.chooseDestination}</option>
              {pois.map((poi) => <option key={poi.poi_id} value={poi.poi_id}>
                {locale === "zh" ? poi.name_cn : poi.name_en}
              </option>)}
            </select>
          )}
        </Field>
        <Field field="adults" label={copy.adultCount} error={error("adults")}>
          <input type="number" min="1" max="8" inputMode="numeric" aria-label={copy.adultCount}
            aria-invalid={invalid("adults")} value={draft.adults} onChange={(event) => update({ adults: event.target.value })} />
        </Field>
        <Field field="children" label={copy.childCount} error={error("children")}>
          <input type="number" min="0" max="4" inputMode="numeric" aria-label={copy.childCount}
            aria-invalid={invalid("children")} value={draft.children} onChange={(event) => update({ children: event.target.value })} />
        </Field>
        {childCount(draft) > 0 && (
          <Field field="childAges" label={copy.childCount} error={error("childAges")}>
            {Array.from({ length: childCount(draft) }, (_, index) => (
              <label key={index} className="booking-field">
                {fill(copy.childAge, index + 1)}
                <input type="number" min="0" max="17" inputMode="numeric" aria-invalid={invalid("childAges")}
                  value={draft.childAges[index] ?? ""} onChange={(event) => {
                    const childAges = Array.from({ length: childCount(draft) }, (_, child) => draft.childAges[child] ?? "");
                    childAges[index] = event.target.value;
                    update({ childAges });
                  }} />
              </label>
            ))}
          </Field>
        )}
      </div>
    );
  }

  if (step === 1) {
    return (
      <div className="space-y-4">
        <button type="button" className="action action-secondary" onClick={() => update(sampleTraveler)}>
          {copy.useDemoTraveler}
        </button>
        <div className="booking-fields">
          <Field field="name" label={copy.nameLabel} error={error("name")}>
            <input aria-label={copy.nameLabel} autoComplete="off" maxLength={60} aria-invalid={invalid("name")}
              value={draft.name} onChange={(event) => update({ name: event.target.value })} />
          </Field>
          <label className="booking-field">
            <span>{copy.genderLabel}</span>
            <select value={draft.gender} onChange={(event) => {
              const gender = genders.find((item) => item === event.target.value);
              if (gender) update({ gender });
            }}>
              {genders.map((gender) => <option key={gender} value={gender}>{copy[gender]}</option>)}
            </select>
          </label>
          <Field field="age" label={copy.adultAge} error={error("age")}>
            <select aria-label={copy.adultAge} aria-invalid={invalid("age")} value={draft.age}
              onChange={(event) => update({ age: event.target.value })}>
              <option value="">{copy.chooseAge}</option>
              {ageRanges.map((age) => <option key={age} value={age}>{age}</option>)}
            </select>
          </Field>
          <Field field="contact" label={copy.contactLabel} error={error("contact")}>
            <input type="email" inputMode="email" autoComplete="off" aria-label={copy.contactLabel}
              aria-invalid={invalid("contact")} maxLength={120} value={draft.contact}
              onChange={(event) => update({ contact: event.target.value })} />
          </Field>
          <label className="booking-field">
            <span>{copy.emergency}</span>
            <input autoComplete="off" maxLength={100} value={draft.emergency}
              onChange={(event) => update({ emergency: event.target.value })} />
          </label>
          <Field field="languages" label={copy.languagesLabel} error={error("languages")}>
            <div className="interest-options">
              {languages.map((language) => (
                <label key={language}>
                  <input type="checkbox" checked={draft.languages.includes(language)}
                    onChange={() => update({ languages: draft.languages.includes(language)
                      ? draft.languages.filter((item) => item !== language) : [...draft.languages, language] })} />
                  {localize(copy, language)}
                </label>
              ))}
            </div>
          </Field>
        </div>
      </div>
    );
  }

  if (step === 2) {
    return (
      <div className="space-y-4">
        <p className="booking-notice">{copy.documentDisclaimer}</p>
        <button type="button" className="action action-secondary"
          onClick={() => update({ passport: "DEMO1234", photo: "sample" })}>{copy.useSamplePassport}</button>
        <div className="booking-fields">
          <p>{copy.documents} · {copy.passport}</p>
          <Field field="passport" label={copy.passportNumber} error={error("passport")}>
            <input aria-label={copy.passportNumber} autoComplete="off" spellCheck={false} maxLength={18}
              aria-invalid={invalid("passport")} value={draft.passport}
              onChange={(event) => update({ passport: event.target.value })} />
          </Field>
          <Field field="photo" label={copy.photoLabel} error={error("photo")}>
            <p className="text-muted-foreground">{copy.imageHint}</p>
            <input type="file" accept="image/jpeg,image/png,image/webp" aria-label={copy.photoLabel}
              aria-invalid={invalid("photo")} onChange={(event) => {
                const photo = event.currentTarget.files?.[0] ?? null;
                event.currentTarget.value = "";
                if (photo) update({ photo });
              }} />
            <PhotoPreview photo={draft.photo} />
            {draft.photo && <button type="button" className="action action-secondary"
              onClick={() => update({ photo: null })}>{copy.removePhoto}</button>}
            <p className="text-muted-foreground">{copy.bookingPhotosOnly}</p>
          </Field>
        </div>
      </div>
    );
  }

  if (step === 3) {
    return (
      <div className="space-y-4">
        <p className="booking-notice">{copy.insuranceDisclaimer}</p>
        <label className="booking-check">
          <input type="checkbox" checked={draft.wantsInsurance}
            onChange={(event) => update({ wantsInsurance: event.target.checked, insurance: "none", minors: false })} />
          {copy.insuranceChoice}
        </label>
        {draft.wantsInsurance && (
          <div className="space-y-4">
            <Field field="insurance" label={copy.insurance} error={error("insurance")}>
              <div className="booking-fields">
                {(["basic", "plus"] as const).map((option) => (
                  <label key={option} className="insurance-card">
                    <span className="booking-check">
                      <input type="radio" name="demo-plan" checked={draft.insurance === option}
                        onChange={() => update({ insurance: option })} />
                      <strong>{copy[option]}</strong>
                    </span>
                    <span>{copy.premium} · {renminbi(locale, demoPlans[option].premium)}</span>
                    <span>{copy.coverage} · {renminbi(locale, demoPlans[option].coverage)}</span>
                    <span>{copy.period} · {copy.oneServiceDay}</span>
                    <span>{copy.fictionalInsurer}</span>
                  </label>
                ))}
              </div>
            </Field>
            {childCount(draft) > 0 && (
              <Field field="minors" label={copy.childCount} error={error("minors")}>
                <label className="booking-check">
                  <input type="checkbox" checked={draft.minors}
                    onChange={(event) => update({ minors: event.target.checked })} />
                  {copy.minorsConsent}
                </label>
              </Field>
            )}
            <details id="demo-terms" className="sample-reviews"><summary>{copy.terms}</summary><p>{copy.termsText}</p></details>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <dl className="preview-facts">
        <div><dt>{copy.selectedGuide}</dt><dd>{guide.nickname}</dd></div>
        <div><dt>{copy.serviceDate}</dt><dd>{displayDate(locale, draft.date)} · {draft.time}</dd></div>
        <div><dt>{copy.serviceDuration}</dt><dd>{copy[draft.duration]}</dd></div>
        <div><dt>{copy.destination}</dt><dd>{place}</dd></div>
        <div><dt>{copy.people}</dt><dd>{Number(draft.adults) + childCount(draft)}</dd></div>
        <div><dt>{copy.passport}</dt><dd>{maskedDocument}</dd></div>
        <div><dt>{copy.insurance}</dt><dd>{copy[plan]}</dd></div>
      </dl>
      <PriceSummary lines={[
        { label: copy.guideFee, amount: price.amount_guide },
        { label: copy.insuranceFee, amount: price.amount_insurance },
      ]} />
      <p className="booking-notice">{copy.paymentDisclaimer}</p>
      <p className="text-muted-foreground">{fill(copy.demoDepositHint, renminbi(locale, demoDeposit))}</p>
      <fieldset className="booking-field">
        <legend>{copy.paymentMethod}</legend>
        {(["demo_card", "meetup"] as const).map((method) => (
          <label key={method} className="booking-check">
            <input type="radio" name="payment-method" checked={draft.payment === method}
              onChange={() => update({ payment: method })} />{copy[method]}
          </label>
        ))}
      </fieldset>
      <Field field="consent" label={copy.confirm} error={error("consent")}>
        <label className="booking-check">
          <input type="checkbox" checked={draft.consent} onChange={(event) => update({ consent: event.target.checked })} />
          {copy.privacyConsent}
        </label>
      </Field>
      {!demoVisitor && <div className="space-y-2">
        <p>{fill(copy.accountRoleGate, copy.visitor)}</p>
        <UserCenterLink expected="visitor" />
      </div>}
    </div>
  );
}

function PhotoPreview({ photo }: { photo: BookingDraft["photo"] }) {
  const { copy } = useLanguage();
  const [image, setImage] = useState<{ file: File; url: string } | null>(null);
  const [failed, setFailed] = useState<File | null>(null);

  useEffect(() => {
    if (!photo || photo === "sample" || !supportedPhoto(photo)) return;
    const url = URL.createObjectURL(photo);
    setImage({ file: photo, url });
    return () => URL.revokeObjectURL(url);
  }, [photo]);

  if (photo === "sample") return <div className="sample-passport"><strong>{copy.passport}</strong><span>{copy.samplePassportLabel}</span></div>;
  if (photo && failed === photo) return <p className="form-error" role="alert">{copy.photoError}</p>;
  if (!image || image.file !== photo) return null;
  return <img className="booking-photo" src={image.url} alt={copy.localPhotoLabel} onError={() => setFailed(image.file)} />;
}
