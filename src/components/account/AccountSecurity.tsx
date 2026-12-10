import { useId, useRef, useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { Modal } from "@/components/ui-kit";
import { WechatEntry } from "@/components/WechatEntry";
import { useBetaAuth } from "@/lib/betaAuth";
import { useLanguage } from "@/lib/language";

export function AccountSecurity() {
  const auth = useBetaAuth();
  const navigate = useNavigate();
  const zh = useLanguage().locale === "zh";
  const dialogId = useId();
  const [dialog, setDialog] = useState<"global" | "delete" | null>(null);
  const [word, setWord] = useState("");
  const [pending, setPending] = useState(false);
  const lock = useRef(false);
  const [error, setError] = useState("");
  const close = () => {
    setDialog(null);
    setWord("");
    setError("");
  };
  async function confirm(event: FormEvent) {
    event.preventDefault();
    if (
      !auth?.client ||
      !auth.session ||
      !dialog ||
      lock.current ||
      (dialog === "delete" && word !== "DELETE")
    )
      return;
    lock.current = true;
    setPending(true);
    setError("");
    try {
      if (dialog === "global") {
        const { error } = await auth.client.auth.signOut({ scope: "global" });
        if (error) throw error;
      } else {
        const response = await fetch("/api/account/delete", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            authorization: "Bearer " + auth.session.access_token,
          },
          body: JSON.stringify({ confirm: word }),
        });
        if (response.status !== 204) throw Error("delete");
        try {
          const { error } = await auth.client.auth.signOut({ scope: "local" });
          if (error) throw error;
        } catch {
          localStorage.removeItem("beijing-go-beta-auth");
          window.location.replace("/login");
          return;
        }
      }
      void navigate("/login", { replace: true });
    } catch {
      setError(
        zh
          ? "操作未获确认。请检查网络或重新登录后再试。"
          : "The operation could not be confirmed. Check your connection or sign in again.",
      );
    } finally {
      lock.current = false;
      setPending(false);
    }
  }
  const deleting = dialog === "delete";
  return (
    <>
      <section className="order-panel space-y-3">
        <h2>{zh ? "账号安全" : "Account security"}</h2>
        <dl>
          <dt>{zh ? "登录邮箱" : "Sign-in email"}</dt>
          <dd dir="ltr">{auth?.session?.user.email}</dd>
        </dl>
        <WechatEntry bind />
        <p>{zh ? "更换邮箱暂未开放。" : "Email changes are currently unavailable."}</p>
        <div className="booking-actions">
          <Link className="action action-secondary" to="/logout">
            {zh ? "退出本机" : "Sign out here"}
          </Link>
          <button className="text-action" type="button" onClick={() => setDialog("global")}>
            {zh ? "退出所有设备" : "Sign out everywhere"}
          </button>
        </div>
      </section>
      {!auth?.owner && <section className="order-panel space-y-3 account-danger">
        <h2>{zh ? "危险区" : "Danger zone"}</h2>
        <button
          className="action action-secondary"
          type="button"
          onClick={() => setDialog("delete")}
        >
          {zh ? "注销账号" : "Delete account"}
        </button>
      </section>}
      <Modal
        open={Boolean(dialog)}
        onClose={close}
        dismissDisabled={pending}
        title={
          deleting
            ? zh
              ? "永久注销账号"
              : "Permanently delete account"
            : zh
              ? "退出所有设备"
              : "Sign out everywhere"
        }
        closeLabel={zh ? "取消" : "Cancel"}
        actions={
          <button form={`${dialogId}`} className="action" disabled={pending || (deleting && word !== "DELETE")}>
            {pending
              ? zh
                ? "处理中…"
                : "Working…"
              : deleting
                ? zh
                  ? "确认永久注销"
                  : "Permanently delete"
                : zh
                  ? "确认退出"
                  : "Confirm sign-out"}
          </button>
        }
      >
        <form id={dialogId} className="entry-form" onSubmit={confirm}>
          <p>
            {deleting
              ? zh
                ? "将永久删除此邮箱在共享项目的登录账号、游客及导游资料、行程、咨询和反馈。使用同一项目账号的应用也会失去此登录身份。"
                : "This permanently deletes your sign-in identity in the shared project, profile, guide details, plans, enquiries and feedback. Other apps using this identity will also lose it."
              : zh
                ? "所有设备的刷新会话将撤销。已签发的访问令牌可能在到期前继续有效。"
                : "Refresh sessions will be revoked on every device. Existing access tokens may work until they expire."}
          </p>
          {deleting && (
            <label className="booking-field">
              {zh ? "输入 DELETE 确认" : "Type DELETE to confirm"}
              <input
                autoComplete="off"
                spellCheck={false}
                value={word}
                disabled={pending}
                onChange={(e) => setWord(e.target.value)}
              />
            </label>
          )}
          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}
        </form>
      </Modal>
    </>
  );
}
