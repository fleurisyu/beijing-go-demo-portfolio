import { useState, type FormEvent } from "react";
import { Link } from "react-router";
import { betaCopy } from "@/content/beta";
import { useBetaSubmission } from "@/lib/betaSubmission";
import { useLanguage } from "@/lib/language";
import { Placeholder } from "./Placeholder";

export function BetaFeedback() {
  const { locale } = useLanguage();
  const labels = betaCopy[locale];
  const [message, setMessage] = useState("");
  const { status, submit } = useBetaSubmission();

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (message.trim()) await submit({ table: "feedback", values: { message: message.trim() } });
  }

  return (
    <Placeholder title={labels.feedbackTitle}>
      {status === "saved" ? <p className="booking-notice" role="status">{labels.feedbackSent}</p> : (
        <form className="planner-panel space-y-4" onSubmit={send} aria-busy={status === "pending"}>
          <label className="booking-field">{labels.feedbackMessage}
            <textarea value={message} onChange={(event) => setMessage(event.target.value)}
              rows={5} maxLength={2000} required disabled={status === "pending"} />
          </label>
          {status === "error" && <p className="form-error" role="alert">{labels.submissionFailed}</p>}
          <button className="action" type="submit" disabled={status === "pending" || !message.trim()}>
            {status === "pending" ? labels.submitting : labels.submitFeedback}
          </button>
        </form>
      )}
      <Link to="/me" className="text-action">{labels.account}</Link>
    </Placeholder>
  );
}
