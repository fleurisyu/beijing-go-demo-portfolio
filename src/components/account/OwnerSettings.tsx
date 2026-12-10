
import { useState } from "react";
import { useBetaAuth } from "@/lib/betaAuth";
import { useLanguage } from "@/lib/language";

type Identity = "visitor" | "guide";
interface Candidate {
  account_id: string;
  email: string;
  display_name: string;
  granted: boolean;
}

export function OwnerSettings({
  mode,
  visitorActive,
  guideStatus,
}: {
  mode: Identity | "admin";
  visitorActive: boolean;
  guideStatus?: string | undefined;
}) {
  const auth = useBetaAuth();
  const zh = useLanguage().locale === "zh";
  const t = (cn: string, en: string) => (zh ? cn : en);
  const [email, setEmail] = useState("");
  const [candidate, setCandidate] = useState<Candidate | null>(null);
  const [removing, setRemoving] = useState<Identity | null>(null);
  const [word, setWord] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  if (!auth?.owner) return null;
  async function manage(confirm: boolean) {
    if (!auth?.client || busy || (confirm && !candidate)) return;
    setBusy(true);
    setMessage("");
    try {
      const { data, error } = await auth.client
        .rpc("manage_admin_grant", {
          target_email: email.trim(),
          confirmed_id: confirm ? candidate!.account_id : null,
        })
        .single<Candidate>();
      if (error || !data) throw error;
      setCandidate(data);
      if (data.granted)
        setMessage(t("该账号已有管理员权限。", "This account has administrator access."));
    } catch {
      setCandidate(null);
      setMessage(
        t(
          "未能确认账号或权限，请核对已注册并验证的邮箱后重试。",
          "Check the verified registered email and try again.",
        ),
      );
    } finally {
      setBusy(false);
    }
  }
  async function change(kind: Identity, enable: boolean) {
    if (!auth?.client || busy || (!enable && (kind !== removing || word !== "DELETE"))) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await auth.client.rpc("change_demo_identity", {
        identity_name: kind,
        enable_identity: enable,
        confirmation: enable ? "" : word,
      });
      if (error) throw error;
      window.location.replace("/me");
    } catch {
      setMessage(
        t("未能确认操作结果，请刷新核对。", "Refresh to check whether the change completed."),
      );
      setBusy(false);
    }
  }
  const name = (kind: Identity) => (kind === "guide" ? t("导游", "Guide") : t("游客", "Traveler"));
  return (
    <section className="order-panel space-y-3">
      {mode === "admin" && (
        <>

          <h2>{t("添加管理员", "Add an administrator")}</h2>
          <form
            className="entry-form"
            onSubmit={(e) => {
              e.preventDefault();
              void manage(false);
            }}
          >
            <label className="booking-field">
              {t("已验证的账号邮箱", "Verified account email")}
              <input
                type="email"
                required
                value={email}
                disabled={busy}
                onChange={(e) => {
                  setEmail(e.target.value);
                  setCandidate(null);
                  setMessage("");
                }}
              />
            </label>
            <button className="action action-secondary" disabled={busy}>
              {t("查找账号", "Find account")}
            </button>
          </form>
          {candidate && (
            <div className="space-y-2">
              <p>
                {candidate.display_name} · {candidate.email}
              </p>
              {!candidate.granted && (
                <>
                  <p>
                    {t(
                      "授权后可查看用户资料、审核导游申请。",
                      "Grant access to user profiles and guide application reviews.",
                    )}
                  </p>
                  <button
                    type="button"
                    className="action"
                    disabled={busy}
                    onClick={() => void manage(true)}
                  >
                    {t("确认授予管理员权限", "Confirm administrator grant")}
                  </button>
                </>
              )}
            </div>
          )}
        </>
      )}
      <h2>{t("身份管理", "Manage identities")}</h2>
      {(["visitor", "guide"] as const)
        .filter((kind) => mode === "admin" || mode === kind)
        .map((kind) => {
          const active = kind === "visitor" ? visitorActive : !!guideStatus;
          return (
            <div key={kind}>
              <button
                type="button"
                disabled={busy}
                className="action action-secondary"
                onClick={() => {
                  setMessage("");
                  setWord("");
                  if (active) setRemoving(kind);
                  else void change(kind, true);
                }}
              >
                {active
                  ? t("注销", "Remove ")
                  : kind === "guide"
                    ? t("申请", "Apply for ")
                    : t("开通", "Enable ")}
                {name(kind)}
                {t("身份", " identity")}
              </button>
            </div>
          );
        })}
      {removing && (
        <form
          className="entry-form"
          onSubmit={(e) => {
            e.preventDefault();
            void change(removing, false);
          }}
        >
          <p>
            {removing === "visitor"
              ? t(
                  "将清除游客简介、旅行偏好、已保存行程和发出的导游咨询。邮箱、共享昵称和管理员权限保留。",
                  "Deletes traveler bio, preferences, saved plans and sent enquiries. Your login, shared name and admin access remain.",
                )
              : t(
                  "将撤下导游卡片，删除导游资料、报价和可约日期。再次申请需重新审核。",
                  "Removes your guide listing, profile, rates and availability. A new application needs approval.",
                )}
          </p>
          <label className="booking-field">
            {t("输入 DELETE 确认", "Type DELETE to confirm")}
            <input value={word} disabled={busy} onChange={(e) => setWord(e.target.value)} />
          </label>
          <div className="booking-actions">
            <button
              type="button"
              className="action action-secondary"
              disabled={busy}
              onClick={() => {
                setRemoving(null);
                setWord("");
              }}
            >
              {t("取消", "Cancel")}
            </button>
            <button className="action" disabled={busy || word !== "DELETE"}>
              {t("确认注销", "Confirm removal")}
              {name(removing)}
            </button>
          </div>
        </form>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
