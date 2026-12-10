import { useEffect, useState } from "react";
import { Link, Navigate, useLocation } from "react-router";
import type { SupabaseClient } from "@supabase/supabase-js";
import { useBetaAuth } from "@/lib/betaAuth";
import { wechatEnabled } from "@/lib/betaConfig";
import { demoNext } from "@/lib/demoSession";
import { useLanguage } from "@/lib/language";

const provider = "custom:wechat";
const returnKey = "beijing-go-wechat-return";
export const wechatCallbackPath = "/auth/wechat/callback";

export function WechatEntry({ bind = false, disabled = false }: { bind?: boolean; disabled?: boolean }) {
  const auth = useBetaAuth();
  const { state } = useLocation();
  const zh = useLanguage().locale === "zh";
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  if (!wechatEnabled || !auth?.client) return null;
  if (bind && auth.session?.user.identities?.some(identity => identity.provider === provider)) {
    return <p>{zh ? "微信已绑定" : "WeChat linked"}</p>;
  }
  async function start() {
    if (!auth?.client || pending) return;
    setPending(true);
    setFailed(false);
    try {
      sessionStorage.setItem(returnKey, bind ? "/me" : demoNext(state));
      const params = { provider, options: { redirectTo: window.location.origin + wechatCallbackPath } } as const;
      const result = bind ? await auth.client.auth.linkIdentity(params) : await auth.client.auth.signInWithOAuth(params);
      if (result.error || !result.data.url) throw Error();
    } catch {
      setFailed(true);
      setPending(false);
    }
  }
  return <div className="space-y-2">
    <button type="button" className="action action-secondary" disabled={disabled || pending} onClick={() => void start()}>
      {bind ? (zh ? "绑定微信" : "Link WeChat") : (zh ? "微信登录" : "Sign in with WeChat")}
    </button>
    {failed && <p role="alert">{zh ? "暂时无法打开微信授权，请重试。" : "Could not open WeChat authorization. Try again."}</p>}
  </div>;
}

// StrictMode and the auth provider can remount the callback while the one-use code is being exchanged.
let exchange: { code: string; result: Promise<boolean> } | undefined;
function finish(client: SupabaseClient, code: string) {
  if (exchange?.code !== code) {
    exchange = { code, result: client.auth.exchangeCodeForSession(code).then(({ data, error }) => !!data.session && !error, () => false) };
  }
  return exchange.result;
}

export function WechatCallback() {
  const auth = useBetaAuth();
  const client = auth?.client;
  const zh = useLanguage().locale === "zh";
  const [result, setResult] = useState<"waiting" | "ok" | "failed">("waiting");
  const [next] = useState(() => {
    try { return demoNext({ next: sessionStorage.getItem(returnKey) }); } catch { return "/"; }
  });
  useEffect(() => {
    let active = true;
    const code = new URLSearchParams(window.location.search).get("code");
    if (!client || !code) { setResult("failed"); return; }
    void finish(client, code).then(ok => {
      if (active) setResult(ok ? "ok" : "failed");
    });
    return () => { active = false; };
  }, [client]);
  useEffect(() => {
    if (result !== "waiting") {
      try { sessionStorage.removeItem(returnKey); } catch { /* Storage may be disabled. */ }
    }
  }, [result]);
  if (result === "ok" && auth?.ready) {
    return <Navigate replace to="/login" state={{ next }} />;
  }
  return <section className="entry-login-content space-y-4">
    {result === "failed" ? <>
      <h1 className="page-title">{zh ? "微信授权未完成" : "WeChat authorization incomplete"}</h1>
      <p>{zh ? "可以用邮箱登录，再到「账号安全」查看微信绑定状态。" : "Sign in with email and check your WeChat link under Account security."}</p>
      <Link replace to="/login" className="action">{zh ? "返回登录" : "Back to sign-in"}</Link>
    </> : <p role="status">{zh ? "正在确认微信授权…" : "Confirming WeChat authorization…"}</p>}
  </section>;
}
