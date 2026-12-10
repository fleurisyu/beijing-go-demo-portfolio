import { publicProjectKey, publicProjectUrl } from "./publicProject";
import { createClient, type Session } from "@supabase/supabase-js";
import { createContext, useContext, useEffect, useState, type ReactNode } from "react";
import { betaEnabled, wechatEnabled } from "./betaConfig";

function createBetaClient() {
  const endpoint = publicProjectUrl;
  const key = publicProjectKey;
  if (!betaEnabled || !endpoint || !key?.startsWith("sb_publishable_")) return null;

  try {
    const url = new URL(endpoint);
    const local = url.protocol === "http:" && ["localhost", "127.0.0.1"].includes(url.hostname);
    if ((!local && url.protocol !== "https:") || url.username || url.password
      || url.pathname !== "/" || url.search || url.hash) return null;

    return createClient(url.origin, key, {
      auth: { flowType: wechatEnabled ? "pkce" : "implicit", detectSessionInUrl: false, storageKey: "beijing-go-public-auth" },
    });
  } catch {
    return null;
  }
}

const client = createBetaClient();
type ProfileAccess = "allowed" | "missing" | "unavailable";
const BetaAuthContext = createContext<{
  client: typeof client;
  ready: boolean;
  session: Session | null;
  accountRole: "visitor" | "guide" | "admin" | null;
  canReview: boolean;
  owner: boolean;
  visitorActive: boolean;
  onboarded: boolean;
  hasGuideProfile: boolean;
  guideStatus: "none" | "pending" | "approved" | "rejected";
  passwordSet: boolean;
  passwordSkipped: boolean;
  accessIssue: Exclude<ProfileAccess, "allowed"> | null;
} | null>(null);

export function BetaAuthProvider({ children }: { children: ReactNode }) {
  const [authSession, setAuthSession] = useState<Session | null>(null);
  const [initialized, setInitialized] = useState(!client);
  const [profile, setProfile] = useState<{ userId: string; access: ProfileAccess; role: "visitor" | "guide" | "admin" | null; owner?: boolean; canReview?: boolean; visitorActive?: boolean; onboarded: boolean; hasGuide?: boolean; guideStatus?: "none" | "pending" | "approved" | "rejected" } | null>(null);
  const userId = authSession?.user.id;

  useEffect(() => {
    if (!client) return;
    const { data: { subscription } } = client.auth.onAuthStateChange((_event, nextSession) => {
      setAuthSession(nextSession);
      setInitialized(true);
      if (!nextSession) setProfile(null);
    });
    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!client || !userId) return;
    const controller = new AbortController();
    const db = client;
    const readProfile = () => db.from("profiles").select("id,role,onboarded,can_review,visitor_active")
      .eq("id", userId).abortSignal(controller.signal).maybeSingle();
    async function loadProfile() {
      const existing = await readProfile();
      if (existing.error || existing.data || controller.signal.aborted) return existing;
      const completed = await db.rpc("ensure_public_traveler").abortSignal(controller.signal);
      if (completed.error) return { data: null, error: completed.error };
      return completed.data === true ? readProfile() : existing;
    }
    const guideRequest = db.from("bg_guide_profiles").select("audit_status")
      .eq("id", userId).abortSignal(controller.signal).maybeSingle();
    const request = Promise.all([loadProfile(), db.rpc("is_admin_owner").abortSignal(controller.signal), guideRequest]);
    void request.then(([{ data, error }, owner, guide]) => {
      if (!controller.signal.aborted) {
        const role = data?.role;
        const known = role === "guide" || role === "visitor" || role === "admin";
        const status = guide?.data?.audit_status;
        const guideStatus = status === "approved" || status === "rejected" || status === "pending" ? status : "none";
        setProfile({ userId, owner: owner.data === true, canReview: data?.can_review === true || role === "admin", visitorActive: data?.visitor_active === true, role: known ? role : null, onboarded: data?.onboarded === true, hasGuide: Boolean(guide?.data), guideStatus,
          access: error ? "unavailable" : data?.id !== userId ? "missing" : known ? "allowed" : "unavailable" });
      }
    }, () => {
      if (!controller.signal.aborted) setProfile({ userId, access: "unavailable", role: null, onboarded: false, hasGuide: false, guideStatus: "none" });
    });
    return () => controller.abort();
  }, [userId]);

  const access = profile && profile.userId === userId ? profile.access : null;
  const ready = initialized && (!userId || access !== null);
  const session = access === "allowed" ? authSession : null;
  const accessIssue = access === "allowed" ? null : access;
  const onboarded = access === "allowed" ? profile?.onboarded === true : true;
  const metadata = authSession?.user.user_metadata as Record<string, unknown> | undefined;
  const passwordSet = metadata?.["password_set"] === true;
  const passwordSkipped = metadata?.["password_skipped"] === true;
  return <BetaAuthContext.Provider value={{ client, ready, session, accessIssue, onboarded, passwordSet, passwordSkipped, hasGuideProfile: !!session && !!profile?.hasGuide, guideStatus: profile?.guideStatus ?? "none", owner: !!session && !!profile?.owner, canReview: !!session && !!profile?.canReview, visitorActive: !!session && !!profile?.visitorActive, accountRole: session ? profile?.role ?? null : null }}>{children}</BetaAuthContext.Provider>;
}

export function useBetaAuth() {
  return useContext(BetaAuthContext);
}
