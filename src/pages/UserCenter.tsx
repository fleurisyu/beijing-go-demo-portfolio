import { useRef, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { demoDestination, demoIdentities, demoLoginMethods, demoPhone, demoRoles, isDemoRole, useDemoSession } from "@/lib/demoSession";
import { fill, useLanguage } from "@/lib/language";
import { useRole } from "@/lib/role";
import type { Role } from "@/types";
import { Placeholder } from "./Placeholder";

export function UserCenter() {
  const { copy } = useLanguage();
  const { role } = useRole();
  return (
    <Placeholder title={role === "guide" ? copy.guideProfileCenter : copy.userCenter} note={copy.accountIntro}>
      <UserDetails key={role} role={role} />
    </Placeholder>
  );
}

function UserDetails({ role }: { role: Role }) {
  const { copy } = useLanguage();
  const { profile, saveProfile, method } = useDemoSession();
  const { setRole } = useRole();
  const { state } = useLocation();
  const navigate = useNavigate();
  const expected = state && typeof state === "object" && "expected" in state ? state.expected : null;
  const [selected, setSelected] = useState<Role>(() => isDemoRole(expected) ? expected : role);
  const [draft, setDraft] = useState<{ nickname?: string; bio?: string }>({});
  const [message, setMessage] = useState<"entryNicknameError" | "accountSaved" | "accountMemoryOnly" | null>(null);
  const nicknameField = useRef<HTMLInputElement>(null);
  const storedNickname = profile?.nickname ?? copy[demoIdentities[role].name];
  const storedBio = profile?.bio ?? "";
  const nickname = draft.nickname ?? storedNickname;
  const bio = draft.bio ?? storedBio;
  const hasEdits = nickname.trim() !== storedNickname || bio.trim() !== storedBio;

  function submitProfile(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const clean = nickname.trim();
    if (clean.length < 2 || clean.length > 24) {
      setMessage("entryNicknameError");
      nicknameField.current?.focus();
      return;
    }
    const persisted = saveProfile({ nickname: clean, bio: bio.trim().slice(0, 160) });
    setDraft({});
    setMessage(persisted ? "accountSaved" : "accountMemoryOnly");
  }

  function switchIdentity(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (selected === role) return;
    setRole(selected);
    void navigate(demoDestination(selected, state));
  }

  return (
    <div className="order-detail-layout">
      <section className="order-panel">
        <h2 className="card-title">{copy.accountProfile}</h2>
        <p className="text-muted-foreground">{copy.entryPrivacy}</p>
        {method && <dl className="preview-facts">
          <div><dt>{copy.loginMethod}</dt><dd>{copy[demoLoginMethods[method].label]}</dd></div>
          <div><dt>{copy.boundPhone}</dt><dd dir="ltr">{demoPhone}</dd></div>
        </dl>}
        <form className="space-y-4" onSubmit={submitProfile} noValidate>
          <label className="booking-field">
            <span>{copy.entryNickname}</span>
            <input ref={nicknameField} autoComplete="off" maxLength={24} value={nickname}
              aria-invalid={message === "entryNicknameError"}
              aria-describedby={message === "entryNicknameError" ? "profile-message" : undefined}
              onChange={(event) => { setDraft({ ...draft, nickname: event.target.value }); setMessage(null); }} />
          </label>
          <label className="booking-field">
            <span>{copy.accountBio}</span>
            <textarea value={bio} maxLength={160} placeholder={copy.accountBioHint}
              onChange={(event) => { setDraft({ ...draft, bio: event.target.value }); setMessage(null); }} />
          </label>
          {message && (
            <p id="profile-message" className={message === "entryNicknameError" ? "form-error" : "booking-notice"}
              role={message === "entryNicknameError" ? "alert" : "status"}>{copy[message]}</p>
          )}
          <button type="submit" className="action" disabled={!hasEdits}>{copy.accountSave}</button>
        </form>
      </section>

      <section className="order-panel">
        <h2 className="card-title">{copy.accountSwitch}</h2>
        <p>{fill(copy.accountCurrentRole, copy[role])}</p>
        <form className="space-y-4" onSubmit={switchIdentity}>
          <label className="booking-field">
            <span>{copy.entryRole}</span>
            <select value={selected} onChange={(event) => {
              if (isDemoRole(event.target.value)) setSelected(event.target.value);
            }}>
              {demoRoles.map((option) => <option key={option} value={option}>{copy[option]}</option>)}
            </select>
          </label>
          <button type="submit" className="action" disabled={selected === role}>{copy.accountSwitchAction}</button>
        </form>
        <div className="booking-actions">
          <Link className="text-action" to={demoIdentities[role].home}>{copy.accountWorkspace}</Link>
          <Link className="action action-secondary" to="/logout">{copy.entrySignOut}</Link>
        </div>
      </section>
    </div>
  );
}
