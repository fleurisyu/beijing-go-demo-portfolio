import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router";
import { useBetaAuth } from "@/lib/betaAuth";
import { useLanguage } from "@/lib/language";
import { Placeholder } from "./Placeholder";

interface Application {
  id: string;
  profiles: { display_name: string } | null;
  university: string;
  languages: { name: string; level: string }[];
  price_per_hour_min: number | null;
  price_per_hour_max: number | null;
  price_per_day_min: number | null;
  price_per_day_max: number | null;
  submitted_at: string | null;
}
function price(min: number | null, max: number | null) {
  return min === null && max === null ? "—" : [min ?? "…", max ?? "…"].join(" – ");
}

export default function GuideReviews() {
  const auth = useBetaAuth();
  const { locale } = useLanguage();
  const tr = (zh: string, en: string) => (locale === "zh" ? zh : en);
  const client = auth?.client;
  const admin = auth?.canReview;
  const [rows, setRows] = useState<Application[] | null>(null);
  const [page, setPage] = useState(0);
  const [revision, setRevision] = useState(0);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const pageSize = 20;
  useEffect(() => {
    if (!client || !admin) return;
    const controller = new AbortController();
    setFailed(false);
    setRows(null);
    async function load() {
      try {
        const { data, error } = await client!
          .from("bg_guide_profiles")
          .select(
            "id,university,languages,price_per_hour_min,price_per_hour_max,price_per_day_min,price_per_day_max,submitted_at,profiles!inner(display_name,role)",
          )
          .eq("audit_status", "pending")
          .eq("profiles.role", "visitor")
          .order("submitted_at", { ascending: true, nullsFirst: true })
          .order("id")
          .range(page * pageSize, (page + 1) * pageSize)
          .abortSignal(controller.signal)
          .returns<Application[]>();
        if (error) throw error;
        if (!controller.signal.aborted) setRows(data);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [client, admin, page, revision]);
  if (!admin) return <Navigate to="/me" replace />;
  const complete = rows?.filter((row) => row.university.trim() && row.languages.length > 0) ?? null;
  async function review(id: string, decision: "approved" | "rejected") {
    if (!client || busy) return;
    setBusy(true);
    setNotice("");
    try {
      const { data, error } = await client.rpc("review_guide_application", {
        application_id: id,
        decision,
      });
      if (error) throw error;
      setNotice(
        data === true
          ? decision === "approved"
            ? tr("申请已通过。", "Application approved.")
            : tr("申请已拒绝。", "Application rejected.")
          : tr(
              "申请已由他人处理或状态已变更。",
              "This application has already been handled or changed.",
            ),
      );
      setPage(0);
    } catch {
      setNotice(
        tr(
          "未能确认审核结果，请刷新列表后再试。",
          "Could not confirm the decision. Refresh the list before retrying.",
        ),
      );
    } finally {
      setRevision((n) => n + 1);
      setBusy(false);
    }
  }
  return (
    <Placeholder title={tr("导游申请审核", "Guide applications")}>
      <Link to="/me" className="text-action">
        {tr("返回账户中心", "Back to account")}
      </Link>
      <button
        type="button"
        className="text-action"
        disabled={busy}
        onClick={() => setRevision((n) => n + 1)}
      >
        {tr("刷新列表", "Refresh list")}
      </button>
      <p role="status">{notice}</p>
      {failed ? (
        <p role="alert">
          {tr("列表加载失败，请刷新重试。", "Could not load applications. Refresh to retry.")}
        </p>
      ) : complete === null ? (
        <p role="status">{tr("正在加载…", "Loading…")}</p>
      ) : complete.length === 0 ? (
        <p>{tr("本页没有待审核申请。", "No pending applications on this page.")}</p>
      ) : (
        complete.slice(0, pageSize).map((row) => (
          <section key={row.id} className="order-panel space-y-3">
            <h2>{row.profiles?.display_name || tr("尚未填写昵称", "No display name yet")}</h2>
            <p>
              {tr("申请编号", "Application ID")} ·{" "}
              <small style={{ overflowWrap: "anywhere" }}>{row.id}</small>
            </p>
            <p>
              {tr("学校", "University")} · {row.university || "—"}
            </p>
            <p>
              {tr("服务语言", "Languages")} ·{" "}
              {(row.languages ?? [])
                .map((l) => l.name)
                .filter(Boolean)
                .join(" / ") || "—"}
            </p>
            <p>
              {tr("每小时（元）", "Hourly (CNY)")} ·{" "}
              {price(row.price_per_hour_min, row.price_per_hour_max)}
            </p>
            <p>
              {tr("每天（元）", "Daily (CNY)")} ·{" "}
              {price(row.price_per_day_min, row.price_per_day_max)}
            </p>
            <p>
              {tr("提交时间", "Submitted")} ·{" "}
              {row.submitted_at
                ? new Date(row.submitted_at).toLocaleString(locale)
                : tr("历史记录未保存时间", "Not recorded")}
            </p>
            <div className="booking-actions">
              <button
                type="button"
                className="action"
                disabled={busy}
                onClick={() => void review(row.id, "approved")}
              >
                {tr("通过", "Approve")}
              </button>
              <button
                type="button"
                className="action action-secondary"
                disabled={busy}
                onClick={() => void review(row.id, "rejected")}
              >
                {tr("拒绝", "Reject")}
              </button>
            </div>
          </section>
        ))
      )}
      <div className="booking-actions">
        {page > 0 && (
          <button className="text-action" disabled={busy} onClick={() => setPage((p) => p - 1)}>
            {tr("上一页", "Previous")}
          </button>
        )}
        {rows && rows.length > pageSize && (
          <button className="text-action" disabled={busy} onClick={() => setPage((p) => p + 1)}>
            {tr("下一页", "Next")}
          </button>
        )}
      </div>
    </Placeholder>
  );
}
