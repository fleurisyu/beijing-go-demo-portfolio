import { useEffect, useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { demoDestination, demoIdentities, demoLoginMethods, demoNext, demoPhone, demoPhoneCode,
  demoRoles, useDemoSession, type DemoLoginMethod } from "@/lib/demoSession";
import { fill, useLanguage } from "@/lib/language";
import type { Role } from "@/types";
import { usePageTitle } from "./Placeholder";

const modes = ["login", "register"] as const;
const methods = ["phone", "email", "wechat"] as const;
type Mode = (typeof modes)[number];
type ErrorKey = "entryRoleError" | "entryNicknameError" | "loginMethodError" | "bindingCodeError";

export function DemoLogin() {
  const { copy } = useLanguage();
  const { start } = useDemoSession();
  const { state } = useLocation();
  const navigate = useNavigate();
  const [chosenRole, chooseRole] = useState<Role | null>(null);
  const [mode, setMode] = useState<Mode>("login");
  const [method, setMethod] = useState<DemoLoginMethod | null>(null);
  const [nickname, setNickname] = useState("");
  const [binding, setBinding] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState<ErrorKey | null>(null);
  const roleField = useRef<HTMLInputElement>(null);
  const nicknameField = useRef<HTMLInputElement>(null);
  const methodField = useRef<HTMLInputElement>(null);
  const codeField = useRef<HTMLInputElement>(null);

  const selected = chosenRole ? demoIdentities[chosenRole] : null;
  const registering = mode === "register";
  const title = binding ? copy.bindPhone : registering ? copy.entryRegisterTitle : copy.entryLoginTitle;
  const loggedOut = state && typeof state === "object" && "loggedOut" in state;
  usePageTitle(title);

  useEffect(() => {
    if (binding) codeField.current?.focus();
  }, [binding]);

  function enter(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!chosenRole) {
      setError("entryRoleError");
      roleField.current?.focus();
      return;
    }
    const clean = nickname.trim();
    if (registering && (clean.length < 2 || clean.length > 24)) {
      setError("entryNicknameError");
      nicknameField.current?.focus();
      return;
    }
    if (!method) {
      setError("loginMethodError");
      methodField.current?.focus();
      return;
    }
    if (!binding) {
      setError(null);
      setCode("");
      setBinding(true);
      return;
    }
    if (!start(chosenRole, method, code, registering ? clean : undefined)) {
      setError("bindingCodeError");
      codeField.current?.focus();
      return;
    }
    void navigate(demoDestination(chosenRole, state), { replace: true });
  }

  return (
    <section className="entry-login">
      <header className="entry-toolbar">
        {binding ? (
          <button type="button" className="text-action" onClick={() => { setBinding(false); setError(null); }}>
            {copy.backToLoginOptions}
          </button>
        ) : <Link className="text-action" to="/welcome" state={{ next: demoNext(state) }}>{copy.entryReturn}</Link>}
        <LanguageSwitcher />
      </header>
      <div className="entry-login-content">
        <h1 className="page-title">{title}</h1>
        <p className="text-muted-foreground">{binding ? copy.bindPhoneHint : copy.entryPrivacy}</p>
        {loggedOut && !binding && <p role="status" className="booking-notice">{copy.signOutDone}</p>}
        <form className="entry-form" onSubmit={enter} noValidate>
          {binding ? (
            <>
              <dl className="preview-facts">
                {method && <div><dt>{copy.loginMethod}</dt><dd>{copy[demoLoginMethods[method].label]}</dd></div>}
                <div><dt>{copy.sampleMobile}</dt><dd dir="ltr">{demoPhone}</dd></div>
              </dl>
              <label className="booking-field">
                <span>{copy.bindingCode}</span>
                <small id="demo-phone-code">{fill(copy.sampleCode, demoPhoneCode)}</small>
                <input ref={codeField} value={code} type="text" inputMode="numeric" maxLength={6}
                  autoComplete="off" aria-invalid={error === "bindingCodeError"}
                  aria-describedby={error === "bindingCodeError" ? "demo-phone-code entry-error" : "demo-phone-code"}
                  onChange={(event) => { setCode(event.target.value.replace(/\D/g, "")); setError(null); }} />
              </label>
            </>
          ) : (
            <>
              <fieldset className="entry-role-group" aria-describedby={error === "entryRoleError" ? "entry-error" : undefined}>
                <legend>{copy.entryRole}</legend>
                <div className="entry-roles">
                  {demoRoles.map((role, index) => (
                    <label key={role} className="entry-role">
                      <input ref={index === 0 ? roleField : undefined} type="radio" name="demo-entry-role"
                        checked={chosenRole === role} onChange={() => { chooseRole(role); setError(null); }} />
                      <span><strong>{copy[role]}</strong>
                        <span className="text-muted-foreground">{copy[demoIdentities[role].hint]}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
              <div className="entry-modes" role="group" aria-label={copy.entryMode}>
                {modes.map((option) => (
                  <button key={option} type="button" className="role-button" aria-pressed={mode === option}
                    onClick={() => { setMode(option); setError(null); }}>
                    {option === "login" ? copy.entrySignIn : copy.entryRegister}
                  </button>
                ))}
              </div>
              {registering ? (
                <label className="booking-field">
                  <span>{copy.entryNickname}</span>
                  <input ref={nicknameField} autoComplete="off" maxLength={24} value={nickname}
                    aria-invalid={error === "entryNicknameError"}
                    aria-describedby={error === "entryNicknameError" ? "nickname-hint entry-error" : "nickname-hint"}
                    onChange={(event) => { setNickname(event.target.value); setError(null); }} />
                  <small id="nickname-hint" className="text-muted-foreground">{copy.entryNicknameHint}</small>
                </label>
              ) : selected && <p>{copy.entrySampleAccount} · {copy[selected.name]}</p>}
              <fieldset className="entry-role-group" aria-describedby={error === "loginMethodError" ? "entry-error" : undefined}>
                <legend>{copy.loginMethod}</legend>
                <div className="entry-roles">
                  {methods.map((option, index) => (
                    <label key={option} className="entry-role">
                      <input ref={index === 0 ? methodField : undefined} type="radio" name="demo-method"
                        checked={method === option} onChange={() => { setMethod(option); setError(null); }} />
                      <span><strong>{copy[demoLoginMethods[option].label]}</strong>
                        <span className="text-muted-foreground">{copy[demoLoginMethods[option].hint]}</span>
                      </span>
                    </label>
                  ))}
                </div>
              </fieldset>
            </>
          )}
          {error && <p id="entry-error" className="form-error" role="alert">{copy[error]}</p>}
          <button className="action entry-submit" type="submit">
            {binding ? copy.confirmBinding : copy.continueToBinding}
          </button>
        </form>
      </div>
    </section>
  );
}
