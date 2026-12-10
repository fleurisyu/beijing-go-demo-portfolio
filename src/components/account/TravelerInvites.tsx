import { useEffect, useState } from "react";
import { Modal } from "@/components/ui-kit";
import { useBetaAuth } from "@/lib/betaAuth";
import { useLanguage } from "@/lib/language";

type Ticket = {
  id: string;
  suffix: string;
  expires_at: string;
  state: "ready" | "reserved" | "used" | "revoked" | "expired";
};

export function TravelerInvites() {
  const auth = useBetaAuth();
  const client = auth?.client;
  const { locale } = useLanguage();
  const t = (cn: string, en: string) => (locale === "zh" ? cn : en);
  const [token, setToken] = useState("");
  const [rows, setRows] = useState<Ticket[] | null>(null);
  const [page, setPage] = useState(0);
  const [revision, refresh] = useState(0);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [message, setMessage] = useState("");
  const [deleting, setDeleting] = useState<Ticket | null>(null);
  const size = 10;
  const states = {
    ready: t("可使用", "Available"),
    reserved: t("等待邮箱验证", "Awaiting verification"),
    used: t("已注册", "Redeemed"),
    revoked: t("已作废", "Revoked"),
    expired: t("已过期", "Expired"),
  };
  useEffect(() => {
    if (!client || !auth?.owner) return;
    const controller = new AbortController();
    setFailed(false);
    setRows(null);
    void client
      .rpc("list_traveler_invites")
      .range(page * size, (page + 1) * size)
      .abortSignal(controller.signal)
      .returns<Ticket[]>()
      .then(({ data, error }) => {
        if (!controller.signal.aborted) {
          setFailed(!!error || !Array.isArray(data));
          setRows(Array.isArray(data) ? data : []);
        }
      });
    return () => controller.abort();
  }, [client, auth?.owner, page, revision]);
  async function issueOrRevoke(id?: string) {
    if (!client || busy) return;
    setBusy(true);
    setMessage("");
    try {
      if (id) {
        const { data, error } = await client.rpc("revoke_traveler_invite", { invite_id: id });
        if (error) throw error;
        if (data === true && rows?.some((row) => row.id === id && token.endsWith(row.suffix)))
          setToken("");
        setMessage(
          data === true
            ? t("邀请码已作废。", "Invitation revoked.")
            : t("邀请码状态已变化。", "Invitation status has changed."),
        );
      } else {
        const { data, error } = await client.rpc("issue_traveler_invite");
        if (error || typeof data !== "string") throw Error();
        setToken(data);
        setPage(0);
      }
    } catch {
      setMessage(t("请刷新列表核对操作结果。", "Refresh the list to check the result."));
    } finally {
      setBusy(false);
      refresh((n) => n + 1);
    }
  }
  async function remove(row: Ticket) {
    if (!client || busy) return;
    setBusy(true);
    try {
      const { error, data } = await client.rpc("delete_traveler_invite", { invite_id: row.id });
      if (error) throw error;
      setDeleting(null);
      if (token.endsWith(row.suffix)) setToken("");
      setMessage(
        data
          ? t("记录已删除。", "Record deleted.")
          : t("记录已被删除。", "Record already deleted."),
      );
      if (page > 0 && rows?.length === 1) setPage(page - 1);
    } catch {
      setDeleting(null);
      setMessage(
        t(
          "未能确认删除结果，请刷新后重试。",
          "Refresh the list to check the result before retrying.",
        ),
      );
    } finally {
      setBusy(false);
      refresh((n) => n + 1);
    }
  }
  return (
    <section className="space-y-3">
      <h2>{t("游客邀请码", "Traveler invitations")}</h2>
      <button type="button" className="action" disabled={busy} onClick={() => void issueOrRevoke()}>
        {t("生成邀请码", "Create invitation")}
      </button>
      {token && (
        <div className="entry-form">
          <label className="booking-field">
            {t(
              "复制给一位游客，7 天内有效。完整码仅在本次显示。",
              "Share with one traveler within 7 days. The full code is shown only here.",
            )}
            <input readOnly value={token} onFocus={(e) => e.target.select()} />
          </label>
          <button
            className="text-action"
            type="button"
            onClick={async () => {
              try {
                await navigator.clipboard.writeText(token);
                setMessage(t("已复制。", "Copied."));
              } catch {
                setMessage(t("请选择并复制上方邀请码。", "Select and copy the code above."));
              }
            }}
          >
            {t("复制邀请码", "Copy code")}
          </button>
        </div>
      )}
      <p role="status">{message}</p>
      {failed ? (
        <button className="text-action" type="button" onClick={() => refresh((n) => n + 1)}>
          {t("加载失败，重试", "Could not load. Retry")}
        </button>
      ) : rows === null ? (
        <p role="status">{t("正在加载…", "Loading…")}</p>
      ) : rows.length === 0 ? (
        <p>{t("暂无邀请码", "No invitations")}</p>
      ) : (
        <ul className="invite-records">
          {rows.slice(0, size).map((row) => (
            <li key={row.id}>
              <div className="invite-heading">
                <code>…{row.suffix}</code>
                <span data-state={row.state}>{states[row.state]}</span>
              </div>
              <small>
                {new Date(row.expires_at).toLocaleDateString(locale)} {t("到期", "expiry")}
              </small>
              <div className="invite-record-actions">
                {(row.state === "ready" || row.state === "reserved") && (
                  <button
                    type="button"
                    className="text-action"
                    disabled={busy}
                    aria-label={t("作废邀请码 ", "Revoke invitation ") + row.suffix}
                    onClick={() => void issueOrRevoke(row.id)}
                  >
                    {t("作废", "Revoke")}
                  </button>
                )}
                <button
                  type="button"
                  className="text-action"
                  disabled={busy}
                  aria-label={t("删除记录 ", "Delete record ") + row.suffix}
                  onClick={() => setDeleting(row)}
                >
                  {t("删除记录", "Delete record")}
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
      <Modal
        open={!!deleting}
        onClose={() => setDeleting(null)}
        dismissDisabled={busy}
        title={t("删除邀请码记录？", "Delete invitation record?")}
        closeLabel={t("取消", "Cancel")}
        actions={
          deleting ? (
            <button
              type="button"
              className="action invite-delete-confirm"
              disabled={busy}
              onClick={() => void remove(deleting)}
            >
              {t("确认删除", "Delete record")}
            </button>
          ) : null
        }
      >
        {deleting && (
          <>
            <p>
              <code>…{deleting.suffix}</code> · {states[deleting.state]}
            </p>
            <p>
              {deleting.state === "ready" || deleting.state === "reserved"
                ? t(
                    "删除后，这个码将无法用于注册。",
                    "This code will stop working for registration.",
                  )
                : t("已注册的游客账号会保留。", "Registered traveler accounts will be kept.")}
            </p>
          </>
        )}
      </Modal>
      <div className="booking-actions">
        {page > 0 && (
          <button type="button" className="text-action" onClick={() => setPage((p) => p - 1)}>
            {t("上一页", "Previous")}
          </button>
        )}
        {rows && rows.length > size && (
          <button type="button" className="text-action" onClick={() => setPage((p) => p + 1)}>
            {t("下一页", "Next")}
          </button>
        )}
      </div>
    </section>
  );
}
