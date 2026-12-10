import { useEffect, useState } from "react";
import { GuideBooking } from "./GuideBooking";
import { Modal } from "@/components/ui-kit";
import { useBetaAuth } from "@/lib/betaAuth";
import { useLanguage } from "@/lib/language";

export type PublicGuide = {
  id: string;
  display_name: string;
  bio: string;
  university: string;
  major: string;
  grade: string;
  languages: { name?: string; level?: string }[] | null;
  specialties: string[] | null;
  service_regions: string[] | null;
  price_per_hour_min: number | string | null;
  price_per_hour_max: number | string | null;
  price_per_day_min: number | string | null;
  price_per_day_max: number | string | null;
  availability: string[] | null;
  rating: number | string | null;
  review_count: number | null;
};

const money = (value: number | string | null) => {
  if (value === null || value === "") return null;
  const number = Number(value);
  return Number.isFinite(number) ? number : null;
};

const range = (min: number | string | null, max: number | string | null, unit: string) => {
  const lo = money(min);
  const hi = money(max);
  if (lo === null && hi === null) return "";
  if (lo !== null && hi !== null) return `¥${lo}–${hi}${unit}`;
  return `¥${lo ?? hi}${unit}`;
};

export function usePublicGuides() {
  const auth = useBetaAuth();
  const [rows, setRows] = useState<PublicGuide[] | null>(null);
  useEffect(() => {
    const client = auth?.client;
    if (!client) return;
    let live = true;
    client.rpc("list_public_guides").then(
      ({ data, error }) => {
        if (live) setRows(error ? [] : ((data as PublicGuide[] | null) ?? []));
      },
      () => {
        if (live) setRows([]);
      },
    );
    return () => {
      live = false;
    };
  }, [auth?.client]);
  return rows;
}

export function PublicGuideCard({ guide }: { guide: PublicGuide }) {
  const zh = useLanguage().locale === "zh";
  const auth = useBetaAuth();
  const me = auth?.session?.user.id;
  const canMessage = Boolean(auth?.session) && me !== guide.id;
  const [open, setOpen] = useState(false);
  const [body, setBody] = useState("");
  const [state, setState] = useState<"idle" | "busy" | "sent" | "error">("idle");
  const hourly = range(guide.price_per_hour_min, guide.price_per_hour_max, zh ? "/小时" : "/hour");
  const daily = range(guide.price_per_day_min, guide.price_per_day_max, zh ? "/天" : "/day");
  const rating = money(guide.rating);

  async function send() {
    if (!auth?.client || !me || state === "busy") return;
    const text = body.trim();
    if (text.length < 10) {
      setState("error");
      return;
    }
    setState("busy");
    const { error } = await auth.client.from("guide_messages").insert({
      guide_id: guide.id,
      sender_id: me,
      body: text,
    });
    if (error) setState("error");
    else {
      setState("sent");
      setBody("");
    }
  }

  return (
    <>
      <article className="order-panel space-y-2">
        <h3 className="card-title">{guide.display_name || (zh ? "未命名导游" : "Unnamed guide")}</h3>
        <p>
          {[guide.university, guide.major, guide.grade].filter(Boolean).join(" · ") ||
            (zh ? "资料待补充" : "Details coming soon")}
        </p>
        {guide.bio && <p>{guide.bio}</p>}
        {guide.languages && guide.languages.length > 0 && (
          <p>
            {zh ? "语言" : "Languages"} ·{" "}
            {guide.languages.map((item) => item.name).filter(Boolean).join("、")}
          </p>
        )}
        {guide.service_regions && guide.service_regions.length > 0 && (
          <p>
            {zh ? "服务区域" : "Areas"} · {guide.service_regions.join("、")}
          </p>
        )}
        {guide.specialties && guide.specialties.length > 0 && (
          <p>
            {zh ? "擅长" : "Specialties"} · {guide.specialties.join("、")}
          </p>
        )}
        <p>{[hourly, daily].filter(Boolean).join(" · ") || (zh ? "价格面议" : "Price on request")}</p>
        <p>
          {rating !== null
            ? `${zh ? "评分" : "Rating"} ${rating.toFixed(1)} · ${guide.review_count ?? 0} ${zh ? "条评价" : "reviews"}`
            : zh
              ? "暂无评价"
              : "No reviews yet"}
        </p>
        <GuideBooking id={guide.id} canBook={canMessage} />
        {canMessage && (
          <button type="button" className="action action-secondary" onClick={() => setOpen(true)}>
            {zh ? "给导游留言" : "Message guide"}
          </button>
        )}
      </article>
      {canMessage && (
        <Modal
          open={open}
          onClose={() => {
            setOpen(false);
            setState("idle");
          }}
          title={zh ? `给 ${guide.display_name || "导游"} 留言` : `Message ${guide.display_name || "guide"}`}
          closeLabel={zh ? "关闭" : "Close"}
          actions={
            state === "sent" ? (
              <button type="button" className="action" onClick={() => setOpen(false)}>
                {zh ? "完成" : "Done"}
              </button>
            ) : null
          }
        >
          {state === "sent" ? (
            <div className="space-y-3">
              <p role="status">
                {zh ? "留言已发送，只有该导游能看到。" : "Sent. Only this guide can read it."}
              </p>
            </div>
          ) : (
            <form
              className="space-y-3"
              onSubmit={(event) => {
                event.preventDefault();
                void send();
              }}
            >
              <label className="booking-field">
                {zh ? "留言内容（10–1000 字）" : "Message (10–1000 characters)"}
                <textarea
                  maxLength={1000}
                  rows={5}
                  value={body}
                  disabled={state === "busy"}
                  onChange={(event) => {
                    setBody(event.target.value);
                    setState("idle");
                  }}
                />
              </label>
              <p className="account-note">
                {zh
                  ? "留言只在平台内送达导游，不会公开，也不需要留电话或邮箱。"
                  : "Messages stay inside the platform, are not public, and need no phone or email."}
              </p>
              {state === "error" && (
                <p className="form-error" role="alert">
                  {zh ? "发送失败，请确认留言至少 10 个字后重试。" : "Could not send. Use at least 10 characters and try again."}
                </p>
              )}
              <button className="action" type="submit" disabled={state === "busy"}>
                {state === "busy" ? (zh ? "发送中…" : "Sending…") : zh ? "发送留言" : "Send message"}
              </button>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
