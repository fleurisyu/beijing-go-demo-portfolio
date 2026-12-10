import { useId, useRef, useState, type FormEvent } from "react";
import { allowedActions, demoDeposit, type OrderAction, type OrderParty } from "@/lib/cancellation";
import { renminbi } from "@/lib/discovery";
import { fill, useLanguage } from "@/lib/language";
import { changeOrder } from "@/lib/orders";
import type { Order } from "@/types";
import { Modal } from "./ui-kit";

const actionLabels = {
  accept: "acceptOrder", complete: "completeOrder", requestCancel: "requestCancellation",
  approveCancel: "approveCancellation", declineCancel: "declineCancellation",
  withdrawCancel: "withdrawCancellation", forceCancel: "forceCancellation",
} as const;

type Decision = "requestCancel" | "forceCancel";

export function OrderActions({ order, role, onUpdate }: { order: Order; role: OrderParty; onUpdate: () => void }) {
  const { copy, locale } = useLanguage();
  const actions = allowedActions(order, role);
  const [ask, setAsk] = useState<Decision | null>(null);
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<"shortReason" | "storageFailed" | "staleOrder" | "unavailableSlot" | "guideNotBookable" | null>(null);
  const running = useRef(false);
  const input = useRef<HTMLTextAreaElement>(null);
  const id = useId();
  const request = order.cancel_request;

  async function apply(action: OrderAction) {
    if (running.current) return;
    if ((action === "requestCancel" || action === "forceCancel") && !reason.trim()) {
      setError("shortReason");
      input.current?.focus();
      return;
    }
    running.current = true;
    setBusy(true);
    setError(null);
    const result = await changeOrder(order.order_id, role, action, { reason, requestId: request?.request_id });
    running.current = false;
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setAsk(null);
    onUpdate();
  }

  function open(action: OrderAction) {
    setError(null);
    if (action === "requestCancel" || action === "forceCancel") {
      setReason("");
      setAsk(action);
    } else {
      void apply(action);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (ask) void apply(ask);
  }

  if (!actions.length && !ask && !error) return null;

  return (
    <div className="space-y-3">
      {request && (
        <section className="booking-notice space-y-2">
          <p><strong>{fill(copy.cancelRequestPending, copy[request.requested_by])}</strong></p>
          <p>{copy.reason} · {request.reason}</p>
          <p>{request.requested_by === role ? copy.awaitCancellation : copy.reviewCancellation}</p>
        </section>
      )}
      <div className="booking-actions">
        {actions.map((action) => (
          <button key={action} type="button" disabled={busy} onClick={() => open(action)}
            className={action === "accept" || action === "complete" || action === "approveCancel" ? "action" : "action action-secondary"}>
            {copy[actionLabels[action]]}
          </button>
        ))}
      </div>
      {busy && !ask && <p role="status">{copy.savingChange}</p>}
      {error && !ask && <p className="form-error" role="alert">{copy[error]}</p>}
      {ask && (
        <Modal open onClose={() => setAsk(null)} title={copy[actionLabels[ask]]}
          closeLabel={copy.close} dismissDisabled={busy}
          actions={
            <button className="action" type="submit" form={`${id}-form`} disabled={busy}>{busy ? copy.savingChange
              : ask === "forceCancel" ? copy.confirmForceCancellation : copy.requestCancellation}</button>
          }>
          <form id={`${id}-form`} className="space-y-3" onSubmit={submit}>
            <p className="booking-notice">{ask === "forceCancel"
              ? fill(copy.forceCancellationHint, renminbi(locale, demoDeposit)) : copy.cancelRequestNotice}</p>
            <label className="booking-field" htmlFor={id}>
              <span>{copy.reason}</span>
              <textarea id={id} ref={input} maxLength={200} placeholder={copy.reasonHint}
                value={reason} disabled={busy} onChange={(event) => { setReason(event.target.value); setError(null); }}
                aria-invalid={error === "shortReason"} aria-describedby={error ? `${id}-error` : undefined} />
            </label>
            {error && <p id={`${id}-error`} className="form-error" role="alert">{copy[error]}</p>}
          </form>
        </Modal>
      )}
    </div>
  );
}
