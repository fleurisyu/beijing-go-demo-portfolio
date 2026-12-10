import { useId, useEffect, useRef, useState, type ReactNode } from "react";
import { renminbi } from "@/lib/discovery";
import { betaEnabled } from "@/lib/betaConfig";
import { pois } from "@/mocks/pois";
import { guideReviewSummary, useReviews } from "@/lib/reviews";
import { fill, localize, useLanguage } from "@/lib/language";
import type { Guide, OrderStatus, TourRoute } from "@/types";

export function Tag({ children }: { children: ReactNode }) {
  return <span className="tag">{children}</span>;
}

export function CardImage({ src, portrait = false }: { src?: string | undefined; portrait?: boolean }) {
  const [failedSource, setFailedSource] = useState<string>();
  return (
    <div className={portrait ? "asset-frame portrait" : "asset-frame"}>
      {src && src !== failedSource && (
        <img src={src} alt="" onError={() => setFailedSource(src)} />
      )}
    </div>
  );
}

export function TourCard({ tour, heading: Heading = "h2", action }: {
  tour: TourRoute; heading?: "h2" | "h3"; action?: ReactNode;
}) {
  const { copy, locale } = useLanguage();
  const showStops = betaEnabled && tour.cover === "/images/tour.svg";
  return (
    <article className="demo-card" data-tour-theme={showStops ? tour.theme : undefined}>
      {!showStops && <CardImage src={tour.cover} />}
      <div className="space-y-2 p-4">
        <Heading className="card-title">{locale === "zh" ? tour.title_cn : tour.title_en}</Heading>
        {locale === "en" && <p lang="zh-CN" className="text-muted-foreground">{tour.title_cn}</p>}
        <div className="flex flex-wrap gap-2">
          <Tag>{localize(copy, tour.theme)}</Tag><Tag>{copy[tour.duration]}</Tag>
        </div>
        {showStops && <ol className="tour-stops" aria-label={copy.itinerary}>
          {tour.itinerary.map(stop => {
            const poi = pois.find(place => place.poi_id === stop.poi_id);
            return poi && <li key={stop.order}>{locale === "zh" ? poi.name_cn : poi.name_en}</li>;
          })}
        </ol>}
        {(tour.group_size || tour.budget_range) && (
          <p className="text-muted-foreground text-sm">
            {[tour.group_size, tour.budget_range].filter(Boolean).join(" · ")}
          </p>
        )}
        {tour.walking_level && <p className="text-muted-foreground text-sm">
          {copy.walking} · {localize(copy, tour.walking_level)}
        </p>}
        {action && <div className="card-action-row">{action}</div>}
      </div>
    </article>
  );
}

export function GuideCard({ guide, heading: Heading = "h2", action }: {
  guide: Guide; heading?: "h2" | "h3"; action?: ReactNode;
}) {
  const { copy, locale } = useLanguage();
  const reviews = guideReviewSummary(guide, useReviews());
  return (
    <article className="demo-card discover-guide-card flex gap-3 p-4">
      <CardImage src={guide.avatar} portrait />
      <div className="min-w-0 space-y-2">
        <Heading className="card-title">{guide.nickname}</Heading>
        <p className="text-muted-foreground">{guide.university === "Example University" ? copy.school : guide.university}</p>
        <p className="text-muted-foreground">{guide.languages.map(({ code }) => localize(copy, code)).join(" · ")}</p>
        {guide.audit_status === "approved" && <Tag>{copy.verifiedDemo}</Tag>}
        <p className="text-muted-foreground text-sm">
          {reviews.rating !== undefined ? fill(copy.reviewsScore, reviews.rating.toFixed(1)) + " · " : ""}
          {reviews.review_count ? fill(copy.reviewCount, reviews.review_count) : copy.noReviews}
        </p>
        <div className="flex flex-wrap gap-2">
          {guide.specialties.map((specialty) => <Tag key={specialty}>{localize(copy, specialty)}</Tag>)}
        </div>
        {guide.price_per_hour !== undefined && (
          <p className="text-sm">{renminbi(locale, guide.price_per_hour)} · {copy.hourlyRate}</p>
        )}
        {guide.price_per_day !== undefined && (
          <p className="text-sm">{renminbi(locale, guide.price_per_day)} · {copy.dailyRate}</p>
        )}
        {action && <div className="card-action-row">{action}</div>}
      </div>
    </article>
  );
}

export function StepBar({ steps, current }: { steps: string[]; current: number }) {
  return (
    <ol className="step-bar">
      {steps.map((step, index) => (
        <li key={step} aria-current={index === current ? "step" : undefined}>{step}</li>
      ))}
    </ol>
  );
}

export function UploadBox({ label }: { label: string }) {
  return <p className="upload-placeholder">{label}</p>;
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  const { copy } = useLanguage();
  return <span className="tag">{copy[status]}</span>;
}

export function EmptyState({
  title,
  hint,
  children,
}: {
  title: string;
  hint?: string;
  children?: ReactNode;
}) {
  return (
    <div className="demo-card space-y-3 p-4">
      <h2 className="card-title">{title}</h2>
      {hint && <p className="text-muted-foreground">{hint}</p>}
      {children}
    </div>
  );
}

export function PriceSummary({ lines }: { lines: { label: string; amount: number }[] }) {
  const { copy, locale } = useLanguage();
  const money = new Intl.NumberFormat(locale === "zh" ? "zh-CN" : "en-US", {
    style: "currency", currency: "CNY", currencyDisplay: "narrowSymbol", maximumFractionDigits: 0,
  });
  const total = lines.reduce((sum, line) => sum + line.amount, 0);
  return (
    <dl className="demo-card price-summary space-y-2 p-4">
      {lines.map(({ label, amount }) => (
        <div key={label}><dt>{label}</dt><dd>{money.format(amount)}</dd></div>
      ))}
      <div className="border-t pt-2 font-semibold"><dt>{copy.total}</dt><dd>{money.format(total)}</dd></div>
    </dl>
  );
}

export function MapPlaceholder({ pointCount = 3 }: { pointCount?: number }) {
  const { copy } = useLanguage();
  return (
    <figure className="demo-card p-4">
      <div className="map-grid" aria-hidden="true">
        {Array.from({ length: Math.min(8, Math.max(0, pointCount)) }, (_, index) => (
          <span key={index} className="map-point">{index + 1}</span>
        ))}
      </div>
      <figcaption className="mt-3 text-muted-foreground">{copy.mapDisclaimer}</figcaption>
    </figure>
  );
}

export function Modal({
  open,
  onClose,
  title,
  closeLabel,
  variant = "modal",
  dismissDisabled = false,
  actions,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  closeLabel: string;
  variant?: "modal" | "drawer";
  dismissDisabled?: boolean;
  actions?: ReactNode;
  children: ReactNode;
}) {
  const titleId = useId();
  const ref = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    return () => {
      if (dialog.open) dialog.close();
    };
  }, [open]);

  function dismiss() {
    if (dismissDisabled) return;
    ref.current?.close();
    onClose();
  }

  return (
    <dialog
      className={variant === "drawer" ? "demo-modal drawer" : "demo-modal"}
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault();
        dismiss();
      }}
    >
      <div className="dialog-layout space-y-4">
        <h2 id={titleId} className="card-title" tabIndex={-1} autoFocus>{title}</h2>
        <div className="dialog-body space-y-4">{children}</div>
        <div className="dialog-actions">
          {actions}
          <button className="action action-secondary" type="button" disabled={dismissDisabled} onClick={dismiss}>{closeLabel}</button>
        </div>
      </div>
    </dialog>
  );
}
