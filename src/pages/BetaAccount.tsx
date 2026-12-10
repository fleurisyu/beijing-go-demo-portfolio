import { useEffect, useState } from "react";
import { Link, Navigate } from "react-router";
import { betaCopy } from "@/content/beta";
import { useBetaAuth } from "@/lib/betaAuth";
import { useLanguage } from "@/lib/language";
import { useRole } from "@/lib/role";
import { OwnerSettings } from "@/components/account/OwnerSettings";
import { AccountSecurity } from "@/components/account/AccountSecurity";
import { ProfileForms, type Profile } from "@/components/account/ProfileForms";
import { GuideProfile, type GuideDetails } from "@/components/account/GuideProfile";
import { Placeholder } from "./Placeholder";
import "@/styles/account.css";

export function BetaAccount() {
  const auth = useBetaAuth();
  const { role, setRole, adminView, setAdminView } = useRole();
  const { locale, copy } = useLanguage();
  const zh = locale === "zh";
  const labels = betaCopy[locale];
  const admin = !!auth?.canReview && adminView;
  const guide = !admin && role === "guide" && auth?.accountRole === "guide";

  const client = auth?.client;
  const user = auth?.session?.user;
  const id = user?.id;
  const [profile, setProfile] = useState<Profile | null>(null);
  const [details, setDetails] = useState<GuideDetails | null>(null);
  const [error, setError] = useState(false);
  const [reload, setReload] = useState(0);
  const [applying, setApplying] = useState(false);
  const [applyFailed, setApplyFailed] = useState(false);
  useEffect(() => {
    if (!client || !id) return;
    const controller = new AbortController();
    setError(false);
    setProfile(null);
    setDetails(null);
    async function load() {
      try {
        const [p, g] = await Promise.all([
          client!
            .from("profiles")
            .select(
              "id,display_name,bio,locale,timezone,created_at,travel_interests,travel_pace,budget_tier,group_type",
            )
            .eq("id", id!)
            .abortSignal(controller.signal)
            .single(),
          client!
            .from("bg_guide_profiles")
            .select(
              "id,bio,university,major,grade,languages,specialties,service_regions,service_items,price_per_hour_min,price_per_hour_max,price_per_day_min,price_per_day_max,availability,audit_status,rating,review_count",
            )
            .eq("id", id!)
            .abortSignal(controller.signal)
            .maybeSingle(),
        ]);
        if (p.error || !p.data || g.error) throw Error();
        if (!controller.signal.aborted) {
          setProfile(p.data as Profile);
          setDetails((g?.data as GuideDetails) ?? null);
        }
      } catch {
        if (!controller.signal.aborted) setError(true);
      }
    }
    void load();
    return () => controller.abort();
  }, [client, id, guide, reload]);
  if (!user) return <Navigate to="/login" replace />;

  async function applyGuide() {
    if (!client || !id || applying) return;
    setApplying(true);
    setApplyFailed(false);
    try {
      const { error: insertError } = await client.from("bg_guide_profiles").insert({ id });
      if (insertError && insertError.code !== "23505") throw insertError;
      setReload((n) => n + 1);
    } catch {
      setApplyFailed(true);
    } finally {
      setApplying(false);
    }
  }

  const identity = admin
    ? zh
      ? "管理员"
      : "Admin"
    : guide
      ? zh
        ? "导游"
        : "Guide"
      : zh
        ? "游客"
        : "Traveler";
  const name = profile?.display_name || (zh ? "尚未设置昵称" : "No display name yet");
  const initials = Array.from(profile?.display_name.trim() || user.email || "•")
    .slice(0, 2)
    .join("")
    .toLocaleUpperCase();
  const colors = ["#e9dcff", "#cdebdc", "#f8dbcb", "#d6e9fc"];
  const hue = Array.from(user.id).reduce((n, c) => n + c.charCodeAt(0), 0) % colors.length;
  const status = details?.audit_status;
  const draft = Boolean(
    details &&
      status === "pending" &&
      (!details.university.trim() || !details.bio.trim() || details.languages.length === 0),
  );
  const audit = draft
    ? zh
      ? "待完善"
      : "Draft"
    : status === "approved"
      ? zh
        ? "已通过"
        : "Approved"
      : status === "rejected"
        ? zh
          ? "未通过"
          : "Rejected"
        : zh
          ? "待审核"
          : "Pending";
  return (
    <Placeholder title={zh ? "账户中心" : "Account center"}>
      <div className="account-layout">
        <aside className="account-sidebar">
          <section className="order-panel account-identity">
            <span
              className="account-initials"
              aria-hidden="true"
              style={{ backgroundColor: colors[hue] }}
            >
              {initials}
            </span>
            <div className="account-person">
              <h2 className="card-title">{profile ? name : identity}</h2>
              <p dir="ltr">{user.email}</p>
            </div>
            <span className="tag">{identity}</span>
            {details && (
              <p>
                {zh ? "审核状态" : "Audit status"} · {audit}
              </p>
            )}
            <p>
              {zh ? "注册于" : "Joined"} {new Date(user.created_at).toLocaleDateString(locale)}
            </p>
            {(auth?.accountRole === "guide" || auth?.canReview) && (
              <fieldset className="booking-actions">
                <legend>{zh ? "当前身份" : "Current identity"}</legend>
                {(["visitor", "guide"] as const).map((v) => (
                  <button
                    type="button"
                    key={v}
                    disabled={v === "guide" ? auth?.accountRole !== "guide" : !auth?.visitorActive}
                    aria-pressed={!admin && role === v}
                    className={!admin && role === v ? "action" : "action action-secondary"}
                    onClick={() => setRole(v)}
                  >
                    {v === "guide" ? (zh ? "导游" : "Guide") : zh ? "游客" : "Traveler"}
                  </button>
                ))}
                {auth?.canReview && <button type="button" className={admin ? "action" : "action action-secondary"}
                  aria-pressed={admin} onClick={() => {setRole("visitor"); setAdminView(true);}}>
                  {zh ? "管理员" : "Admin"}
                </button>}
              </fieldset>
            )}
          </section>
          <nav className="account-links" aria-label={zh ? "账户链接" : "Account links"}>
            {admin && <Link className="text-action" to="/admin/guides">
              {zh ? "审核导游申请" : "Review guide applications"}
            </Link>}
            {!guide && !admin && (
              <>
                <Link className="text-action" to="/orders">{zh ? "我的服务订单" : "My service orders"}</Link>
                  <Link className="text-action" to="/saved-plans">
                  {labels.savedPlans}
                </Link>
                <Link className="text-action" to="/feedback">
                  {labels.feedbackTitle}
                </Link>
              </>
            )}
            <Link className="text-action" to="/set-password?change=1">
              {labels.changePassword}
            </Link>
            <Link className="text-action" to="/privacy">
              {labels.privacy}
            </Link>
          </nav>
        </aside>
        <div className="account-sections">
          {error ? (
            <div className="order-panel">
              <p className="form-error" role="alert">
                {labels.profileUnavailable}
              </p>
              <button className="text-action" type="button" onClick={() => setReload((n) => n + 1)}>
                {zh ? "重试" : "Retry"}
              </button>
            </div>
          ) : !profile ? (
            <p role="status">{copy.loading}</p>
          ) : (
            <>
              {auth?.owner && <OwnerSettings mode={admin ? "admin" : guide ? "guide" : "visitor"} visitorActive={auth.visitorActive} guideStatus={status} />}
              <details className="account-section" open>
                <summary>{zh ? "资料与偏好" : "Profile and preferences"}</summary>
                <div className="account-section-body">
                  <ProfileForms
                    key={role}
                    profile={profile}
                    update={setProfile}
                    visitor={!guide && !admin}
                  />
                </div>
              </details>
              {details && (guide || (status !== "approved" && (!admin || auth?.owner))) ? (
                <details className="account-section">
                  <summary>
                    {zh ? "导游资料" : "Guide profile"} · {audit}
                  </summary>
                  <div className="account-section-body">
                    {status === "pending" && <p className="account-note">{labels.guideReviewPending}</p>}
                    <GuideProfile guide={details} name={name} />
                  </div>
                </details>
              ) : !details && !guide && !admin ? (
                <details className="account-section">
                  <summary>{labels.guideApplyTitle}</summary>
                  <div className="account-section-body">
                    <section className="order-panel space-y-2">
                      <p>{labels.guideApplyBody}</p>
                      {applyFailed && (
                        <p className="form-error" role="alert">
                          {labels.guideApplyFailed}
                        </p>
                      )}
                      <button
                        type="button"
                        className="action"
                        disabled={applying}
                        onClick={() => void applyGuide()}
                      >
                        {applying ? labels.guideApplying : labels.guideApply}
                      </button>
                    </section>
                  </div>
                </details>
              ) : null}
              <details className="account-section">
                <summary>{zh ? "账号与安全" : "Account and security"}</summary>
                <div className="account-section-body">
                  <AccountSecurity />
                </div>
              </details>
            </>
          )}
        </div>
      </div>
    </Placeholder>
  );
}

export function BetaLogout() {
  const auth = useBetaAuth();
  const { copy, locale } = useLanguage();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!auth?.session) return <Navigate to="/login" replace />;

  async function signOut() {
    if (!auth?.client || pending) return;
    setPending(true);
    setFailed(false);
    try {
      const { error } = await auth.client.auth.signOut({ scope: "local" });
      if (error) setFailed(true);
    } catch {
      setFailed(true);
    } finally {
      setPending(false);
    }
  }

  return (
    <Placeholder title={copy.signOutConfirm} note="">
      {failed && (
        <p className="form-error" role="alert">
          {betaCopy[locale].logoutFailure}
        </p>
      )}
      <div className="booking-actions">
        <Link className="action action-secondary" to="/me">
          {copy.userCenter}
        </Link>
        <button
          className="action"
          type="button"
          disabled={pending}
          onClick={() => {
            void signOut();
          }}
        >
          {copy.entrySignOut}
        </button>
      </div>
    </Placeholder>
  );
}
