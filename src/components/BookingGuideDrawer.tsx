import { useState } from "react";
import { FilterSelect } from "@/components/DiscoveryFilters";
import { bookingGuides } from "@/content/bookingGuide";
import { useLanguage } from "@/lib/language";
import { Modal } from "./ui-kit";

export function BookingGuideDrawer() {
  const { copy, locale } = useLanguage();
  const [open, setOpen] = useState(false);
  const [id, setId] = useState("forbidden-city");
  const content = bookingGuides.find((guide) => guide.id === id)?.copy[locale];

  return (
    <>
      <button type="button" className="action action-secondary" onClick={() => setOpen(true)}>{copy.bookingGuide}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={copy.bookingGuide}
        closeLabel={copy.close} variant="drawer">
        <p className="booking-notice">{copy.bookingGuideNote}</p>
        <FilterSelect label={copy.placeChooser} value={id} includeAll={false} onChange={setId}
          options={bookingGuides.map((guide) => ({ value: guide.id, label: guide.copy[locale].name }))} />
        {content && (
          <section className="space-y-3">
            <h3 className="card-title">{content.name}</h3>
            <ol className="booking-guide-steps">
              {content.steps.map((step, index) => <li key={index}>{step}</li>)}
            </ol>
          </section>
        )}
      </Modal>
    </>
  );
}
