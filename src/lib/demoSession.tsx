import { createContext, useContext, useState, type ReactNode } from "react";
import type { Role } from "@/types";
import { useRole } from "./role";

const sessionKey = "bg_demo_session";
export const demoRoles = ["visitor", "guide"] as const;
export const demoIdentities = {
  visitor: { home: "/", name: "entryVisitorName", hint: "entryVisitorHint" },
  guide: { home: "/guide/orders", name: "entryGuideName", hint: "entryGuideHint" },
} as const;
export const demoLoginMethods = {
  phone: { label: "loginPhone", hint: "loginPhoneHint" },
  email: { label: "loginEmail", hint: "loginEmailHint" },
  wechat: { label: "loginWechat", hint: "loginWechatHint" },
} as const;
export type DemoLoginMethod = keyof typeof demoLoginMethods;
export const demoPhone = "+1 202-555-0108";
export const demoPhoneCode = "123456";

export type DemoProfile = { nickname: string; bio: string };
type Profiles = Partial<Record<Role, DemoProfile>>;
type Session = { profiles: Profiles; method: DemoLoginMethod | null };

type DemoSession = {
  active: boolean;
  method: DemoLoginMethod | null;
  profile: DemoProfile | undefined;
  start: (role: Role, method: DemoLoginMethod, code: string, nickname?: string) => boolean;
  saveProfile: (profile: DemoProfile) => boolean;
  end: () => void;
};

const DemoSessionContext = createContext<DemoSession | null>(null);

function objectRecord(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function isLoginMethod(value: unknown): value is DemoLoginMethod {
  return typeof value === "string" && Object.hasOwn(demoLoginMethods, value);
}

function readSession(): Session | null {
  try {
    const raw = sessionStorage.getItem(sessionKey);
    if (raw === "1") return { profiles: {}, method: null };
    if (!raw) return null;
    const data = objectRecord(JSON.parse(raw));
    if (!data) return null;
    const storedProfiles = objectRecord(data["profiles"]) ?? data;
    const profiles: Profiles = {};
    for (const role of demoRoles) {
      const item = objectRecord(storedProfiles[role]);
      const nickname = item?.["nickname"];
      const bio = item?.["bio"];
      if (typeof nickname === "string" && typeof bio === "string") {
        profiles[role] = { nickname: nickname.slice(0, 24), bio: bio.slice(0, 160) };
      }
    }
    const method = data["method"];
    return { profiles, method: isLoginMethod(method) ? method : null };
  } catch {
    return null;
  }
}

function rememberSession(session: Session | null) {
  try {
    if (session === null) sessionStorage.removeItem(sessionKey);
    else sessionStorage.setItem(sessionKey, JSON.stringify(session));
    return true;
  } catch {
    return false;
  }
}

export function DemoSessionProvider({ children, restore = true }: { children: ReactNode; restore?: boolean }) {
  const { role, setRole } = useRole();
  const [session, setSession] = useState(() => restore ? readSession() : null);

  function start(nextRole: Role, method: DemoLoginMethod, code: string, nickname = "") {
    if (!isLoginMethod(method) || code !== demoPhoneCode) return false;
    const profiles: Profiles = { ...session?.profiles };
    if (nickname) profiles[nextRole] = { nickname, bio: profiles[nextRole]?.bio ?? "" };
    const next = { profiles, method };
    setRole(nextRole);
    setSession(next);
    rememberSession(next);
    return true;
  }

  function saveProfile(profile: DemoProfile) {
    if (!session?.method) return false;
    const next = { ...session, profiles: { ...session.profiles, [role]: profile } };
    setSession(next);
    return rememberSession(next);
  }

  function end() {
    rememberSession(null);
    setSession(null);
  }

  return (
    <DemoSessionContext.Provider value={{
      active: Boolean(session?.method), method: session?.method ?? null,
      profile: session?.profiles[role], start, saveProfile, end,
    }}>
      {children}
    </DemoSessionContext.Provider>
  );
}

export function useDemoSession() {
  const session = useContext(DemoSessionContext);
  if (!session) throw new Error("Demo session provider missing.");
  return session;
}

export function isDemoRole(value: unknown): value is Role {
  return demoRoles.some((role) => role === value);
}

export function isDemoEntry(pathname: string) {
  return /^\/(welcome|login)\/*$/i.test(pathname);
}

export function isDemoLogout(pathname: string) {
  return /^\/logout\/*$/i.test(pathname);
}

export function demoNext(state: unknown) {
  if (!state || typeof state !== "object" || !("next" in state) || typeof state.next !== "string") return "/";
  const candidate = state.next;
  if (!candidate.startsWith("/") || candidate.startsWith("//") || /[\\\x00-\x1f\x7f]/.test(candidate)) return "/";
  const pathname = candidate.split(/[?#]/, 1)[0] ?? "";
  if (isDemoEntry(pathname) || isDemoLogout(pathname)) return "/";
  return candidate;
}

export function demoDestination(role: Role, state: unknown) {
  const next = demoNext(state);
  const pathname = next.split(/[?#]/, 1)[0]?.toLowerCase() ?? "/";
  const guideOrder = /^\/guide\/orders\/*$/.test(pathname) || pathname.startsWith("/guide/order/");
  const guideBoard = /^\/guide-requests\/*$/.test(pathname);
  if (role === "guide") return guideOrder || guideBoard ? next : demoIdentities.guide.home;
  return guideOrder ? demoIdentities.visitor.home : next;
}
