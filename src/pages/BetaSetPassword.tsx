import { useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate, useSearchParams } from "react-router";
import { betaCopy } from "@/content/beta";
import { useBetaAuth } from "@/lib/betaAuth";
import { useLanguage } from "@/lib/language";
import { Placeholder } from "./Placeholder";

export function BetaSetPassword() {
  const auth = useBetaAuth();
  const { locale } = useLanguage();
  const labels = betaCopy[locale];
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const change = params.get("change") === "1";
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<"mismatch" | "weak" | "failed" | null>(null);

  if (!auth?.session) return <Navigate to="/login" replace />;

  const strong = password.length >= 8 && /[A-Za-z]/.test(password) && /\d/.test(password);
  const metadata = auth.session.user.user_metadata ?? {};

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth?.client || pending) return;
    if (password !== confirm) {
      setError("mismatch");
      return;
    }
    if (!strong) {
      setError("weak");
      return;
    }
    setPending(true);
    setError(null);
    try {
      const { error: updateError } = await auth.client.auth.updateUser({
        password,
        data: { ...metadata, password_set: true, password_skipped: false },
      });
      if (updateError) throw updateError;
      navigate("/me", { replace: true });
    } catch {
      setError("failed");
    } finally {
      setPending(false);
    }
  }

  async function skip() {
    if (!auth?.client || pending) return;
    setPending(true);
    setError(null);
    try {
      const { error: updateError } = await auth.client.auth.updateUser({
        data: { ...metadata, password_skipped: true },
      });
      if (updateError) throw updateError;
      navigate("/me", { replace: true });
    } catch {
      setError("failed");
    } finally {
      setPending(false);
    }
  }

  return (
    <Placeholder
      title={change ? labels.changePassword : labels.setPasswordTitle}
      note={labels.setPasswordIntro}
    >
      <form className="entry-form" onSubmit={save} aria-busy={pending}>
        <label className="booking-field">
          {labels.newPassword}
          <input
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={72}
            required
            value={password}
            disabled={pending}
            onChange={(event) => {
              setPassword(event.target.value);
              setError(null);
            }}
          />
        </label>
        <label className="booking-field">
          {labels.confirmPassword}
          <input
            type="password"
            autoComplete="new-password"
            minLength={8}
            maxLength={72}
            required
            value={confirm}
            disabled={pending}
            onChange={(event) => {
              setConfirm(event.target.value);
              setError(null);
            }}
          />
        </label>
        <p className="account-note">{labels.passwordRule}</p>
        {error && (
          <p className="form-error" role="alert">
            {error === "mismatch"
              ? labels.passwordMismatch
              : error === "weak"
                ? labels.passwordWeak
                : labels.passwordFailed}
          </p>
        )}
        <button className="action entry-submit" type="submit" disabled={pending}>
          {pending ? labels.passwordSaving : labels.setPasswordSave}
        </button>
        {!change && (
          <button className="text-action" type="button" disabled={pending} onClick={() => void skip()}>
            {labels.setPasswordSkip}
          </button>
        )}
      </form>
      <div className="booking-actions">
        <Link className="text-action" to="/me">
          {locale === "zh" ? "返回账户中心" : "Back to account"}
        </Link>
        <Link className="text-action" to="/logout">
          {locale === "zh" ? "退出登录" : "Sign out"}
        </Link>
      </div>
    </Placeholder>
  );
}
