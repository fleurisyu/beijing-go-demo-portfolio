import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import { WechatEntry } from "@/components/WechatEntry";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { betaCopy } from "@/content/beta";
import { useBetaAuth } from "@/lib/betaAuth";
import { useLanguage } from "@/lib/language";
import { usePageTitle } from "./Placeholder";

export function BetaLogin() {
  const { locale, copy: shared } = useLanguage();
  const copy = betaCopy[locale];
  const auth = useBetaAuth();
  const [query, setQuery] = useSearchParams();
  const { state } = useLocation();
  const registration = query.get("register") === "1";
  const zh = locale === "zh";
  const [email, setEmail] = useState("");
  const [sentTo, setSentTo] = useState("");
  const [code, setCode] = useState("");
  const [pending, setPending] = useState(false);
  const [canResend, setCanResend] = useState(true);
  const [error, setError] = useState<"sendFailure" | "verifyFailure" | null>(
    null,
  );
  const [passwordMode, setPasswordMode] = useState(false);
  const [password, setPassword] = useState("");
  const [passwordError, setPasswordError] = useState(false);
  const codeInput = useRef<HTMLInputElement>(null);
  const validCode = /^[0-9]{6,10}$/.test(code);
  usePageTitle(copy.loginTitle);

  useEffect(() => {
    if (sentTo) codeInput.current?.focus();
  }, [sentTo]);

  useEffect(() => {
    if (canResend) return;
    const timer = window.setTimeout(() => setCanResend(true), 60_000);
    return () => window.clearTimeout(timer);
  }, [canResend]);

  async function sendCode(address: string, register = false) {
    if (!auth?.client || pending) return;
    setPending(true);
    setError(null);
    try {
      const { error: sendError } = await auth.client.auth.signInWithOtp({
        email: address, options: { shouldCreateUser: register },
      });
      if (sendError && (register || !["otp_disabled", "signup_disabled", "user_not_found"].includes(sendError.code ?? ""))) {
        setError("sendFailure");
        return;
      }
      setSentTo(address);
      setCanResend(false);
      setCode("");
    } catch {
      setError("sendFailure");
    } finally {
      setPending(false);
    }
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth?.client || pending) return;
    if (!sentTo) {
      await sendCode(email.trim().toLowerCase(), registration);
      return;
    }

    if (!validCode) return;
    setPending(true);
    setError(null);
    try {
      const { data, error: verifyError } = await auth.client.auth.verifyOtp({
        email: sentTo,
        token: code,
        type: "email",
      });
      if (verifyError || !data.session) setError("verifyFailure");
    } catch {
      setError("verifyFailure");
    } finally {
      setPending(false);
    }
  }

  async function passwordSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!auth?.client || pending) return;
    setPending(true);
    setPasswordError(false);
    try {
      const { error: signInError } = await auth.client.auth.signInWithPassword({
        email: email.trim().toLowerCase(),
        password,
      });
      if (signInError) setPasswordError(true);
    } catch {
      setPasswordError(true);
    } finally {
      setPending(false);
    }
  }

  async function clearUnenrolledSession() {
    if (!auth?.client || pending) return;
    setPending(true);
    setError(null);
    try {
      const { error: signOutError } = await auth.client.auth.signOut({ scope: "local" });
      if (signOutError) setError("sendFailure");
    } catch {
      setError("sendFailure");
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="entry-login visitor-login">
      <header className="entry-toolbar">
        <Link to="/" className="wordmark glass-brand">{shared.appName}</Link>
        <div className="header-tools">
          <Link to="/privacy" className="text-action">
            {copy.privacy}
          </Link>
          <LanguageSwitcher />
        </div>
      </header>
      <div className="login-spread">
        <div className="login-landscape" aria-hidden="true" />
        <div className="entry-login-content">
          <h1 className="page-title">
            {sentTo
              ? zh
                ? "验证邮箱"
                : "Verify your email"
              : registration
                ? zh
                  ? "注册游客账号"
                  : "Create an account"
                : zh
                  ? "登录京游伴"
                  : "Sign in"}
          </h1>
          {!sentTo && auth?.client && !auth.accessIssue && (
            <div
              className="auth-mode-switch"
              role="group"
              aria-label={zh ? "选择登录或注册" : "Choose how to enter"}
            >
              {([false, true] as const).map((join) => (
                <button
                  key={String(join)}
                  type="button"
                  disabled={pending}
                  aria-pressed={registration === join}
                  onClick={() => {
                    if (registration === join) return;
                    setQuery(join ? { register: "1" } : {}, { replace: true, state });
                    setPasswordMode(false);
                    setPassword("");
                    setPasswordError(false);
                    setError(null);
                  }}
                >
                  {join ? (zh ? "邮箱注册" : "Register") : zh ? "邮箱登录" : "Email sign-in"}
                </button>
              ))}
            </div>
          )}
          {!auth?.client ? (
            <p className="booking-notice" role="status">
              {copy.unavailable}
            </p>
          ) : auth.accessIssue ? (
            <div className="entry-form">
              <p className="form-error" role="alert">
                {auth.accessIssue === "missing" ? copy.notEnrolled : copy.accessUnavailable}
              </p>
              {error && (
                <p className="form-error" role="alert">
                  {copy.logoutFailure}
                </p>
              )}
              <button
                className="action action-secondary"
                type="button"
                disabled={pending}
                onClick={() => {
                  void clearUnenrolledSession();
                }}
              >
                {copy.changeEmail}
              </button>
            </div>
          ) : passwordMode && !registration ? (
            <form className="entry-form" onSubmit={passwordSubmit} aria-busy={pending}>
              <label className="booking-field">
                {copy.email}
                <input
                  type="email"
                  autoComplete="email"
                  dir="ltr"
                  maxLength={254}
                  required
                  value={email}
                  disabled={pending}
                  onChange={(event) => setEmail(event.target.value)}
                />
              </label>
              <label className="booking-field">
                {copy.passwordLabel}
                <input
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  disabled={pending}
                  onChange={(event) => {
                    setPassword(event.target.value);
                    setPasswordError(false);
                  }}
                />
              </label>
              {passwordError && (
                <p className="form-error" role="alert">
                  {copy.passwordLoginFailed}
                </p>
              )}
              <button className="action entry-submit" type="submit" disabled={pending}>
                {copy.passwordLogin}
              </button>
              <button
                className="text-action"
                type="button"
                disabled={pending}
                onClick={() => {
                  setPasswordMode(false);
                    setPassword("");
                  setPasswordError(false);
                }}
              >
                {copy.codeLogin}
              </button>
            </form>
          ) : (
            <form className="entry-form" onSubmit={submit} aria-busy={pending}>
              {sentTo ? (
                <>
                  <p role="status">
                    {registration
                      ? zh
                        ? "请查收邮箱验证码，完成游客注册。"
                        : "Check your email for a code to finish registration."
                      : copy.sent}
                  </p>
                  <p dir="ltr">{sentTo}</p>
                  <label className="booking-field">
                    {copy.code}
                    <input
                      type="text"
                      className="verification-digits"
                      inputMode="numeric"
                      autoComplete="one-time-code"
                      pattern="[0-9]{6,10}"
                      required
                      ref={codeInput}
                      maxLength={10}
                      value={code}
                      disabled={pending}
                      onChange={(event) => {
                        setCode(event.target.value.replace(/\D/g, ""));
                        setError(null);
                      }}
                    />
                  </label>
                </>
              ) : (
                <label className="booking-field">
                  {copy.email}
                  <input
                    type="email"
                    autoComplete="email"
                    dir="ltr"
                    maxLength={254}
                    required
                    value={email}
                    disabled={pending}
                    onChange={(event) => setEmail(event.target.value)}
                  />
                </label>
              )}
              {error && (
                <p className="form-error" role="alert">
                  {copy[error]}
                </p>
              )}
              <button
                className="action entry-submit"
                type="submit"
                disabled={pending || Boolean(sentTo && !validCode)}
              >
                {sentTo ? copy.verify : copy.send}
              </button>
              {!sentTo && !registration && (
                <button
                  type="button"
                  disabled={pending}
                  className="text-action"
                  onClick={() => {
                    setPasswordMode(true);
                    setPasswordError(false);
                    setError(null);
                  }}
                >
                  {copy.passwordLogin}
                </button>
              )}
              {sentTo && (
                <div className="booking-actions">
                  <button
                    className="action action-secondary"
                    type="button"
                    disabled={pending || !canResend}
                    onClick={() => {
                      void sendCode(sentTo, registration);
                    }}
                  >
                    {copy.resend}
                  </button>
                  <button
                    className="text-action"
                    type="button"
                    disabled={pending}
                    onClick={() => {
                      setSentTo("");
                      setCanResend(true);
                      setError(null);
                    }}
                  >
                    {copy.changeEmail}
                  </button>
                </div>
              )}
            </form>
          )}
          {!sentTo && !registration && auth?.client && !auth.accessIssue && <WechatEntry disabled={pending} />}
        </div>
      </div>
    </section>
  );
}
