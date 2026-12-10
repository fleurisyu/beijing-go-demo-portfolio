import { useId, useRef, useState, type FormEvent } from "react";
import { useLanguage } from "@/lib/language";
import { reviewTags, submitReview } from "@/lib/reviews";
import { Modal } from "./ui-kit";

export function ReviewModal({ orderId, onSaved }: { orderId: string; onSaved: () => void }) {
  const { copy } = useLanguage();
  const [open, setOpen] = useState(false);
  const [rating, setRating] = useState("");
  const [comment, setComment] = useState("");
  const [tags, setTags] = useState<string[]>([]);
  const [error, setError] = useState<Awaited<ReturnType<typeof submitReview>>>(null);
  const [busy, setBusy] = useState(false);
  const running = useRef(false);
  const ratingField = useRef<HTMLSelectElement>(null);
  const commentField = useRef<HTMLTextAreaElement>(null);
  const formId = useId();

  function show() {
    setOpen(true);
    setError(null);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (running.current) return;
    running.current = true;
    setBusy(true);
    setError(null);
    const error = await submitReview(orderId, Number(rating), comment, tags);
    running.current = false;
    setBusy(false);
    if (error) {
      setError(error);
      window.requestAnimationFrame(() => {
        if (error === "ratingError") ratingField.current?.focus();
        if (error === "commentError") commentField.current?.focus();
      });
      return;
    }
    setOpen(false);
    onSaved();
  }

  return (
    <div>
      <button type="button" className="action action-secondary" onClick={show}>{copy.reviewOrder}</button>
      <Modal open={open} onClose={() => setOpen(false)} title={copy.reviewOrder}
        closeLabel={copy.close} dismissDisabled={busy}
        actions={
          <button type="submit" form={formId} className="action" disabled={busy}>
            {busy ? copy.savingChange : copy.submitReview}
          </button>
        }>
        <p>{copy.reviewFormIntro}</p>
        <form id={formId} className="space-y-4" onSubmit={save} noValidate>
          <fieldset className="space-y-4" disabled={busy}>
            <label className="booking-field">
              <span>{copy.reviewRating}</span>
              <select ref={ratingField} value={rating} aria-invalid={error === "ratingError"}
                onChange={(event) => { setRating(event.target.value); setError(null); }}>
                <option value="">{copy.reviewRating}</option>
                {[5, 4, 3, 2, 1].map((score) => <option key={score}>{score}</option>)}
              </select>
            </label>
            <fieldset className="filter-options">
              <legend>{copy.reviewTags}</legend>
              <div className="interest-options">
                {reviewTags.map((tag) => (
                  <label key={tag}>
                    <input type="checkbox" checked={tags.includes(tag)}
                      onChange={() => setTags((current) =>
                        current.includes(tag) ? current.filter((item) => item !== tag) : [...current, tag],
                      )} />
                    {copy[tag]}
                  </label>
                ))}
              </div>
            </fieldset>
            <label className="booking-field">
              <span>{copy.reviewComment}</span>
              <textarea ref={commentField} value={comment} maxLength={300} aria-invalid={error === "commentError"}
                placeholder={copy.reviewCommentHint}
                onChange={(event) => { setComment(event.target.value); setError(null); }} />
            </label>
          </fieldset>
          {error && <p className="form-error" role="alert">{copy[error]}</p>}
        </form>
      </Modal>
    </div>
  );
}
