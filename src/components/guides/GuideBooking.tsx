import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useBetaAuth } from "@/lib/betaAuth";
import { useLanguage } from "@/lib/language";

export function GuideBooking({ id, canBook }: { id: string; canBook: boolean }) {
  const client = useBetaAuth()?.client,
    zh = useLanguage().locale === "zh";
  const [show, setShow] = useState(false),
    [feedback, setFeedback] = useState<{ stars: number; comment: string }[] | null>(null);
  const [err, setErr] = useState(false),
    [phase, setPhase] = useState<"idle" | "busy" | "done" | "error">("idle");
  useEffect(() => {
    if (!show || !client) return;
    const ac = new AbortController();
    setErr(false);
    setFeedback(null);
    void client
      .rpc("guide_feedback", { g: id })
      .abortSignal(ac.signal)
      .then(({ data, error }) => {
        if (!ac.signal.aborted) {
          setErr(Boolean(error));
          setFeedback(data ?? []);
        }
      });
    return () => ac.abort();
  }, [show, client, id]);
  return (
    <>
      <details onToggle={(e) => setShow(e.currentTarget.open)}>
        <summary>{zh ? "游客评价" : "Traveler reviews"}</summary>
        {err ? (
          <p role="alert">{zh ? "读取失败，请重新展开。" : "Could not load. Reopen to retry."}</p>
        ) : feedback === null ? (
          <p role="status">…</p>
        ) : feedback.length ? (
          feedback.map((r, i) => (
            <p key={i}>
              {r.stars}/5 · {r.comment}
            </p>
          ))
        ) : (
          <p>{zh ? "暂无评价" : "No reviews yet"}</p>
        )}
      </details>
      {canBook && (
        <details>
          <summary>{zh ? "预约这位导游" : "Request this guide"}</summary>
          {phase === "done" ? (
            <Link className="text-action" to="/orders">
              {zh ? "已提交，查看订单" : "Request sent · View orders"}
            </Link>
          ) : (
            <form
              className="entry-form"
              onSubmit={async (e) => {
                e.preventDefault();
                if (!client || phase === "busy") return;
                const f = new FormData(e.currentTarget);
                setPhase("busy");
                try {
                  const { error } = await client.rpc("request_service", {
                    g: id,
                    d: f.get("date"),
                    itinerary: String(f.get("route")).trim(),
                  });
                  setPhase(error ? "error" : "done");
                } catch {
                  setPhase("error");
                }
              }}
            >
              <label className="booking-field">
                {zh ? "服务日期" : "Visit date"}
                <input
                  type="date"
                  required
                  name="date"
                  min={new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" })}
                />
              </label>
              <label className="booking-field">
                {zh ? "路线或集合地点" : "Route or meeting place"}
                <input required maxLength={180} name="route" />
              </label>
              {phase === "error" && (
                <p role="alert">
                  {zh
                    ? "预约未成功，请核对日期及已有订单再试。"
                    : "Check the date and existing bookings, then retry."}
                </p>
              )}
              <button disabled={phase === "busy"} className="action">
                {zh ? "提交预约" : "Request booking"}
              </button>
            </form>
          )}
        </details>
      )}
    </>
  );
}
