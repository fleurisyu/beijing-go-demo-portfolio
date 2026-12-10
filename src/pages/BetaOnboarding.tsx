import { useState } from "react";
import { Navigate } from "react-router";
import { betaCopy } from "@/content/beta";
import { useBetaAuth } from "@/lib/betaAuth";
import { useLanguage } from "@/lib/language";
import { Placeholder } from "./Placeholder";

export function BetaOnboarding() {
  const auth = useBetaAuth();
  const { locale } = useLanguage();
  const labels = betaCopy[locale];
  const [busy, setBusy] = useState<"visitor" | "guide" | null>(null);
  const [failed, setFailed] = useState(false);

  if (!auth?.session) return <Navigate to="/login" replace />;
  if (auth.onboarded) return <Navigate to="/me" replace />;

  async function choose(kind: "visitor" | "guide") {
    if (!auth?.client || !auth.session || busy) return;
    setBusy(kind);
    setFailed(false);
    try {
      const id = auth.session.user.id;
      if (kind === "guide") {
        const { error } = await auth.client.from("bg_guide_profiles").insert({ id });
        if (error && error.code !== "23505") throw error;
      }
      const { error } = await auth.client
        .from("profiles")
        .update({ onboarded: true })
        .eq("id", id);
      if (error) throw error;
      // 重新载入页面，强制刷新登录档案里的 onboarded 状态
      window.location.assign(kind === "guide" ? "/me" : "/");
    } catch {
      setFailed(true);
    } finally {
      setBusy(null);
    }
  }

  return (
    <Placeholder title={labels.onboardTitle} note={labels.onboardIntro}>
      {failed && (
        <p className="form-error" role="alert">
          {labels.onboardFailed}
        </p>
      )}
      <div className="account-onboarding">
        <button
          type="button"
          className="action"
          disabled={busy !== null}
          onClick={() => void choose("visitor")}
        >
          {busy === "visitor" ? labels.guideApplying : labels.onboardVisitor}
        </button>
        <button
          type="button"
          className="action action-secondary"
          disabled={busy !== null}
          onClick={() => void choose("guide")}
        >
          {busy === "guide" ? labels.guideApplying : labels.onboardGuide}
        </button>
      </div>
      <p className="account-note">{labels.onboardGuideHint}</p>
    </Placeholder>
  );
}
