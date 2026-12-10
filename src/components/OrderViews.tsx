import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useLocation, useParams } from "react-router";
import { demoDeposit } from "@/lib/cancellation";
import { insuranceRecord, identityRecord } from "@/lib/demoDocs";
import { displayDate, renminbi } from "@/lib/discovery";
import { fill, useLanguage, type Locale } from "@/lib/language";
import { saveOrderNote, statuses, useOrderNote, useOrders } from "@/lib/orders";
import { guides, tours } from "@/mocks";
import { useReviews } from "@/lib/reviews";
import { pois } from "@/mocks/pois";
import { Placeholder } from "@/pages/Placeholder";
import type { Order, OrderStatus } from "@/types";
import { OrderActions } from "./OrderActions";
import { RoleGate } from "./RoleGate";
import { ReviewModal } from "./ReviewModal";
import { EmptyState, Modal, PriceSummary, StatusBadge } from "./ui-kit";

type Audience = "visitor" | "guide";
const statusHints = {
  pending: "waitingGuide", confirmed: "confirmedHint",
  completed: "completedHint", cancelled: "cancelledHint",
} as const;

export function orderPlace(order: Order, locale: Locale) {
  const tour = tours.find((item) => item.tour_id === order.tour_id);
  if (tour) return locale === "zh" ? tour.title_cn : tour.title_en;
  return (Array.isArray(order.poi_ids) ? order.poi_ids : []).flatMap((id) => {
    const place = pois.find((item) => item.poi_id === id);
    return place ? [locale === "zh" ? place.name_cn : place.name_en] : [];
  }).join(" · ");
}

function orderGuide(order: Order) {
  return guides.find((guide) => guide.guide_id === order.guide_id)?.nickname ?? order.guide_id;
}

function orderPath(role: Audience, order: Order) {
  return `${role === "guide" ? "/guide/order/" : "/order/"}${order.order_id}`;
}

function listPath(role: Audience) {
  return role === "guide" ? "/guide/orders" : "/orders";
}

function useNotice() {
  const [shown, setShown] = useState(0);
  useEffect(() => {
    if (!shown) return;
    const timer = window.setTimeout(() => setShown(0), 2500);
    return () => window.clearTimeout(timer);
  }, [shown]);
  return { shown: Boolean(shown), show: () => setShown((current) => current + 1) };
}

function OrderTrip({ order, role }: { order: Order; role: Audience }) {
  const { copy, locale } = useLanguage();
  const place = orderPlace(order, locale);
  return (
    <dl className="order-facts">
      <div><dt>{role === "guide" ? copy.visitor : copy.guide}</dt><dd>{role === "guide" ? copy.demoGuest : orderGuide(order)}</dd></div>
      <div><dt>{copy.serviceDate}</dt><dd>{displayDate(locale, order.service_date)} · {order.time_slot}</dd></div>
      <div><dt>{copy.people}</dt><dd>{order.adults_count + (order.children_count ?? 0)}</dd></div>
      {place && <div><dt>{copy.destination}</dt><dd>{place}</dd></div>}
      <div><dt>{copy.amount}</dt><dd>{renminbi(locale, order.total_amount)}</dd></div>
    </dl>
  );
}

export function OrderList({ role }: { role: Audience }) {
  const { copy } = useLanguage();
  const isGuide = role === "guide";
  return (
    <Placeholder title={isGuide ? copy.guideOrders : copy.myOrders}
      note={isGuide ? copy.guideDeskIntro : copy.ordersDisclaimer}
      headingClassName={isGuide ? "guide-workspace-heading" : undefined}>
      <RoleGate expected={role}><OrdersContent role={role} /></RoleGate>
    </Placeholder>
  );
}

function OrdersContent({ role }: { role: Audience }) {
  const { copy } = useLanguage();
  const { state } = useLocation();
  const orders = useOrders();
  const [filter, setFilter] = useState<OrderStatus | "all">(role === "guide" ? "pending" : "all");
  const notice = useNotice();
  const missing = Boolean(state && typeof state === "object" && "orderMissing" in state);
  const visible = filter === "all" ? orders : orders.filter((order) => order.status === filter);
  const filters = ["all", ...statuses] as const;

  return (
    <section className="space-y-4">
      {missing && <p className="booking-notice" role="status">{copy.orderMissing}</p>}
      <div className="order-filters" role="group" aria-label={copy.status}>
        {filters.map((status) => (
          <button key={status} type="button" className="role-button"
            aria-pressed={filter === status} onClick={() => setFilter(status)}>
            {status === "all" ? copy.allOptions : copy[status]}{" "}
            ({status === "all" ? orders.length : orders.filter((order) => order.status === status).length})
          </button>
        ))}
      </div>
      {notice.shown && <p className="booking-notice" role="status">{copy.savedChange}</p>}
      {visible.length ? (
        <div className={role === "guide" ? "order-grid guide-order-queue" : "order-grid"}>
          {visible.map((order) => (
            <article key={order.order_id} className="order-panel">
              <header>
                <h2 className="card-title">{order.order_id}</h2><StatusBadge status={order.status} />
              </header>
              <OrderTrip order={order} role={role} />
              {role === "visitor" && order.cancel_request && (
                <p className="booking-notice">{fill(copy.cancelRequestPending, copy[order.cancel_request.requested_by])}</p>
              )}
              {role === "visitor" && <p className="text-muted-foreground">
                {order.insurancePlan === "none" ? copy.noPlanSelected : copy.planSelected}
              </p>}
              <div className="booking-actions">
                <Link className="action action-secondary" to={orderPath(role, order)}>{copy.viewOrder}</Link>
                {role === "guide" && <OrderActions order={order} role={role} onUpdate={notice.show} />}
              </div>
            </article>
          ))}
        </div>
      ) : (
        <EmptyState title={role === "guide" ? copy.noGuideOrders : copy.noOrders}
          hint={role === "guide" ? copy.guideDeskEmpty : copy.noOrdersState}>
          {role === "visitor" && <Link className="action" to="/guides">{copy.browseGuides}</Link>}
          {filter !== "all" && <button type="button" className="action action-secondary" onClick={() => setFilter("all")}>{copy.allOptions}</button>}
        </EmptyState>
      )}
    </section>
  );
}

export function OrderDetail({ role }: { role: Audience }) {
  const { copy } = useLanguage();
  const { orderId } = useParams();
  const order = useOrders().find((item) => item.order_id === orderId);
  if (!order) return <Navigate to={listPath(role)} replace state={{ orderMissing: true }} />;

  return (
    <Placeholder title={role === "guide" ? copy.guideOrderDetail : copy.orderDetail} note={copy.ordersDisclaimer}>
      <RoleGate expected={role}><OrderDetailContent order={order} role={role} /></RoleGate>
    </Placeholder>
  );
}

function OrderDetailContent({ order, role }: { order: Order; role: Audience }) {
  const { copy, locale } = useLanguage();
  const { state } = useLocation();
  const note = useOrderNote(order.order_id);
  const notice = useNotice();
  const [contactOpen, setContactOpen] = useState(false);
  const created = Boolean(state && typeof state === "object" && "created" in state);
  const insurance = insuranceRecord(order);
  const review = useReviews().find((item) => item.order_id === order.order_id);
  const reviewNotice = useNotice();

  return (
    <div className="space-y-4">
      <Link className="text-action" to={listPath(role)}>{copy.backToOrders}</Link>
      {created && order.status === "pending" && <p className="booking-notice" role="status">{copy.orderCreated}</p>}
      {notice.shown && <p className="booking-notice" role="status">{copy.savedChange}</p>}
      <div className="order-detail-layout">
        <section className="order-panel">
          <header><h2 className="card-title">{order.order_id}</h2><StatusBadge status={order.status} /></header>
          <p>{copy[statusHints[order.status]]}</p>
          <OrderTrip order={order} role={role} />
          {order.cancel_reason && <p><strong>{copy.reason}</strong> · {order.cancel_reason}</p>}
          {order.forced_cancellation && (
            <p className="booking-notice">
              {fill(copy.forceCancellationResult, copy[order.forced_cancellation.cancelled_by])}
              {" · "}{renminbi(locale, order.forced_cancellation.deposit_deducted)}
            </p>
          )}
          {(order.status === "pending" || order.status === "confirmed") && (
            <p className="text-muted-foreground">{fill(copy.demoDepositHint, renminbi(locale, demoDeposit))}</p>
          )}
          <OrderActions order={order} role={role} onUpdate={notice.show} />
        </section>
        <section className="order-panel">
          {role === "visitor" ? (
            <>
              <h2 className="card-title">{copy.records}</h2>
              <dl className="order-facts">
                <div><dt>{copy.passport}</dt><dd>{order.docMasked}</dd></div>
                <div><dt>{copy.documents}</dt><dd>{identityRecord(order).id_number_encrypted}</dd></div>
                <div><dt>{copy.insurance}</dt><dd>{copy[order.insurancePlan]}</dd></div>
                <div><dt>{copy.paymentMethod}</dt><dd>{copy[order.paymentMethod]}</dd></div>
              </dl>
              {insurance.status === "selected" && (
                <details id="demo-terms" className="sample-reviews">
                  <summary>{copy.terms}</summary>
                  <p>{copy.insuranceDisclaimer}</p>
                  <p>{copy.coverage} · {renminbi(locale, Number(insurance.coverage))}</p>
                  <p>{copy.termsText}</p>
                </details>
              )}
              <PriceSummary lines={[
                { label: copy.guideFee, amount: order.amount_guide },
                { label: copy.insuranceFee, amount: order.amount_insurance ?? 0 },
              ]} />
              <h2 className="card-title">{copy.notes}</h2>
              <p>{note || copy.noNote}</p>
              {order.status === "completed" && (
                review ? <p>{copy.reviewExists} {fill(copy.reviewsScore, review.rating)}</p>
                  : <ReviewModal orderId={order.order_id} onSaved={reviewNotice.show} />
              )}
              {reviewNotice.shown && (
                <p className="booking-notice" role="status">{copy.reviewSaved}</p>
              )}
            </>
          ) : (
            <>
              <OrderNote key={order.order_id} orderId={order.order_id} storedNote={note}
                readOnly={order.status === "cancelled"} />
              {order.status === "completed" && (
                <p>{review ? `${copy.reviewsDisclaimer} ${fill(copy.reviewsScore, review.rating)}` : copy.noReviews}</p>
              )}
            </>
          )}
          {order.status === "confirmed" && (
            <button type="button" className="action action-secondary" onClick={() => setContactOpen(true)}>
              {copy.contactDemo}
            </button>
          )}
        </section>
      </div>
      <Modal open={contactOpen} onClose={() => setContactOpen(false)} title={copy.contactDemo} closeLabel={copy.close}>
        <p>{copy.demoContact}</p>
      </Modal>
    </div>
  );
}

function OrderNote({ orderId, storedNote, readOnly }: { orderId: string; storedNote: string; readOnly: boolean }) {
  const { copy } = useLanguage();
  const [value, setValue] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<"noteSaved" | "storageFailed" | null>(null);
  const text = value ?? storedNote;

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || readOnly) return;
    setBusy(true);
    const saved = await saveOrderNote(orderId, text);
    if (saved) setValue(null);
    setFeedback(saved ? "noteSaved" : "storageFailed");
    setBusy(false);
  }

  if (readOnly) return <div><h2 className="card-title">{copy.notes}</h2><p>{storedNote || copy.noNote}</p></div>;

  return (
    <form className="space-y-3" onSubmit={save}>
      <label className="booking-field">
        <span className="card-title">{copy.notes}</span>
        <textarea value={text} maxLength={300} placeholder={copy.notesHint} disabled={busy}
          onChange={(event) => { setValue(event.target.value); setFeedback(null); }} />
      </label>
      <button type="submit" className="action action-secondary" disabled={busy || text.trim() === storedNote}>
        {busy ? copy.savingChange : copy.saveNote}
      </button>
      {feedback && <p role={feedback === "noteSaved" ? "status" : "alert"}>{copy[feedback]}</p>}
    </form>
  );
}
