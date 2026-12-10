import { useEffect, useState } from "react";
import { Navigate } from "react-router";
import { useBetaAuth } from "@/lib/betaAuth";
import { useLanguage } from "@/lib/language";
import { Placeholder } from "./Placeholder";

type Message = {
  id: string;
  body: string;
  created_at: string;
  read_at: string | null;
  sender_name: string;
};

export function GuideMessages() {
  const auth = useBetaAuth();
  const { locale } = useLanguage();
  const zh = locale === "zh";
  const [rows, setRows] = useState<Message[] | null>(null);
  const [failed, setFailed] = useState<"load" | "read" | null>(null);
  const [attempt, setAttempt] = useState(0);
  const client = auth?.client;
  const uid = auth?.session?.user.id;

  useEffect(() => {
    if (!client || !uid) return;
    const db = client;
    const controller = new AbortController();
    const { signal } = controller;
    setFailed(null);
    async function load() {
      let phase: "load" | "read" = "load";
      try {
        const response = await db.rpc("list_guide_messages").abortSignal(signal);
        if (signal.aborted) return;
        if (response.error) throw response.error;
        const messages: Message[] = response.data ?? [];
        setRows(messages);
        phase = "read";
        const unread = messages.filter(message => !message.read_at).map(message => message.id);
        for (let i = 0; i < unread.length && !signal.aborted; i += 75) {
          const { error } = await db.from("guide_messages").update({ read_at: new Date().toISOString() })
            .eq("guide_id", uid!).in("id", unread.slice(i, i + 75)).is("read_at", null).abortSignal(signal);
          if (error) throw error;
        }
      } catch {
        if (!signal.aborted) setFailed(phase);
      }
    }
    void load();
    return () => controller.abort();
  }, [client, uid, attempt]);

  if (!auth?.session) return <Navigate to="/login" replace />;
  if (auth.accountRole !== "guide") return <Navigate to="/me" replace />;

  return (
    <Placeholder
      title={zh ? "收到的留言" : "Messages"}
      note={zh ? "游客通过导游卡片发来的留言，只有你能看到。" : "Messages sent from your guide card. Only you can read them."}
    >
      {failed && <div role="alert" className="space-y-2">
        <p>{failed === "load"
          ? (zh ? "留言加载失败。" : "Could not load messages.")
          : (zh ? "已读状态未同步。" : "Could not sync read status.")}</p>
        <button className="action action-secondary" type="button" onClick={() => setAttempt(n => n + 1)}>
          {zh ? "重试" : "Retry"}
        </button>
      </div>}
      {failed === "load" ? null : !rows ? (
        <p role="status">{zh ? "加载中…" : "Loading…"}</p>
      ) : rows.length === 0 ? (
        <p className="account-note">{zh ? "还没有留言。" : "No messages yet."}</p>
      ) : (
        <ul className="space-y-3">
          {rows.map((row) => (
            <li key={row.id} className="order-panel space-y-1">
              <p>
                <strong>{row.sender_name}</strong>{" "}
                <span className="account-note">{new Date(row.created_at).toLocaleString(locale)}</span>
              </p>
              <p>{row.body}</p>
            </li>
          ))}
        </ul>
      )}
    </Placeholder>
  );
}
