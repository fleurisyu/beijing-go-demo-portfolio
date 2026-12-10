import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useBetaAuth } from "@/lib/betaAuth";
import { useLanguage } from "@/lib/language";
import { Placeholder } from "./Placeholder";

const states = {
  requested: ["待接单", "Requested"],
  accepted: ["已接单", "Accepted"],
  served: ["等待游客确认", "Awaiting confirmation"],
  completed: ["已完成", "Completed"],
  cancelled: ["已取消", "Cancelled"],
};
type Order = {
  id: string;
  traveler_id: string;
  guide_id: string;
  route: string;
  visit_date: string;
  status: keyof typeof states;
  service_reviews: { stars: number; comment: string } | null;
};
export default function ServiceOrders({ guide = false }: { guide?: boolean }) {
  const auth = useBetaAuth();
  const client = auth?.client,
    me = auth?.session?.user.id;
  const zh = useLanguage().locale === "zh";
  const [rows, setRows] = useState<Order[]>([]);
  const [busy, setBusy] = useState(false),
    [failure, setFailure] = useState(false),
    [loading, setLoading] = useState(true);
  const [rev, setRev] = useState(0),
    [page, setPage] = useState(0);
  useEffect(() => {
    if (!client || !me) return;
    const ac = new AbortController();
    setLoading(true);
    setFailure(false);
    void client
      .from("service_orders")
      .select("id,traveler_id,guide_id,route,visit_date,status,service_reviews(stars,comment)")
      .eq(guide ? "guide_id" : "traveler_id", me)
      .order("created_at", { ascending: false })
      .order("id")
      .range(page * 20, page * 20 + 20)
      .abortSignal(ac.signal)
      .returns<Order[]>()
      .then(({ data, error }) => {
        if (!ac.signal.aborted) {
          setRows(data ?? []);
          setFailure(Boolean(error));
          setLoading(false);
        }
      });
    return () => ac.abort();
  }, [client, me, guide, rev, page]);
  async function submit(o: Order, action: string, form?: FormData) {
    if (!client || busy) return;
    setBusy(true);
    setFailure(false);
    try {
      if (form) {
        const { error } = await client
          .from("service_reviews")
          .insert({
            order_id: o.id,
            stars: Number(form.get("stars")),
            comment: String(form.get("comment")).trim(),
          });
        if (error) throw error;
      } else {
        const { data, error } = await client.rpc("progress_service", {
          o: o.id,
          next_status: action,
        });
        if (!data || error) throw Error();
      }
      setRev((n) => n + 1);
    } catch {
      setFailure(true);
    } finally {
      setBusy(false);
    }
  }
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "Asia/Shanghai" });
  return (
    <Placeholder
      title={guide ? (zh ? "服务订单" : "Guide orders") : zh ? "我的订单" : "My orders"}
      note=""
    >
      {failure && (
        <p role="alert">
          {zh
            ? "操作未完成，请刷新查看最新状态。"
            : "Could not complete. Refresh to check the current status."}{" "}
          <button className="text-action" onClick={() => setRev((n) => n + 1)}>
            {zh ? "刷新" : "Refresh"}
          </button>
        </p>
      )}
      {loading ? (
        <p role="status">{zh ? "正在读取订单…" : "Loading orders…"}</p>
      ) : (
        <>
          {!rows.length && !failure && (
            <section className="route-journal">
              <h2>{zh ? "暂无订单" : "No orders yet"}</h2>
              {!guide && (
                <Link to="/guides" className="text-action">
                  {zh ? "查看导游" : "Browse guides"}
                </Link>
              )}
            </section>
          )}
          {rows.slice(0, 20).map((o) => (
            <article key={o.id} className="route-journal space-y-3">
              <time>{o.visit_date}</time>
              <h2>{o.route}</h2>
              <p>{states[o.status][zh ? 0 : 1]}</p>
              <div className="booking-actions">
                {guide && o.status === "requested" && (
                  <button
                    disabled={busy}
                    className="action"
                    onClick={() => void submit(o, "accepted")}
                  >
                    {zh ? "接受预约" : "Accept booking"}
                  </button>
                )}
                {o.status === "requested" && (
                  <button
                    disabled={busy}
                    className="action action-secondary"
                    onClick={() => void submit(o, "cancelled")}
                  >
                    {zh ? "取消预约" : "Cancel booking"}
                  </button>
                )}
                {guide && o.status === "accepted" && (
                  <button
                    className="action"
                    disabled={busy || o.visit_date > today}
                    onClick={() => void submit(o, "served")}
                  >
                    {zh ? "标记服务已结束" : "Mark service delivered"}
                  </button>
                )}
                {!guide && o.status === "served" && (
                  <button
                    className="action"
                    disabled={busy}
                    onClick={() => void submit(o, "completed")}
                  >
                    {zh ? "确认完成服务" : "Confirm completion"}
                  </button>
                )}
              </div>
              {o.service_reviews ? (
                <p>
                  {o.service_reviews.stars} / 5 · {o.service_reviews.comment}
                </p>
              ) : (
                !guide &&
                o.status === "completed" && (
                  <form
                    className="entry-form"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void submit(o, "review", new FormData(e.currentTarget));
                    }}
                  >
                    <label className="booking-field">
                      {zh ? "服务评分" : "Service rating"}
                      <select name="stars" defaultValue="" required>
                        <option disabled value="">
                          {zh ? "选择评分" : "Choose a rating"}
                        </option>
                        {[5, 4, 3, 2, 1].map((n) => (
                          <option key={n} value={n}>
                            {n} / 5
                          </option>
                        ))}
                      </select>
                    </label>
                    <label className="booking-field">
                      {zh ? "公开评价（隐去身份）" : "Public review (anonymous)"}
                      <textarea required name="comment" maxLength={500} />
                    </label>
                    <button className="action" disabled={busy}>
                      {zh ? "提交评价" : "Submit review"}
                    </button>
                  </form>
                )
              )}
            </article>
          ))}
          <div className="booking-actions">
            {page > 0 && (
              <button onClick={() => setPage((p) => p - 1)}>{zh ? "上一页" : "Previous"}</button>
            )}
            {rows.length > 20 && (
              <button onClick={() => setPage((p) => p + 1)}>{zh ? "下一页" : "Next"}</button>
            )}
          </div>
        </>
      )}
    </Placeholder>
  );
}
