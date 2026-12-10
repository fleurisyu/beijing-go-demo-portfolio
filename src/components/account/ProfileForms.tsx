import { useEffect, useState, type FormEvent, type ReactNode } from "react";
import { useBetaAuth } from "@/lib/betaAuth";
import { useLanguage, type Locale } from "@/lib/language";

export interface Profile {
  id: string;
  display_name: string;
  bio: string;
  locale: Locale;
  timezone: string;
  created_at: string;
  travel_interests: string[];
  travel_pace: string;
  budget_tier: string;
  group_type: string;
}

export function AccountForm({
  title,
  children,
  save,
}: {
  title: string;
  children: ReactNode;
  save: (data: FormData) => Promise<void>;
}) {
  const zh = useLanguage().locale === "zh";
  const [status, setStatus] = useState<"idle" | "busy" | "saved" | "error">("idle");
  const [failure, setFailure] = useState("");
  useEffect(() => {
    if (status !== "saved") return;
    const timer = window.setTimeout(() => setStatus("idle"), 4000);
    return () => window.clearTimeout(timer);
  }, [status]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (status === "busy") return;
    const data = new FormData(event.currentTarget);
    setStatus("busy");
    try {
      await save(data);
      setStatus("saved");
    } catch (error) {
      setFailure(error instanceof Error ? error.message : "");
      setStatus("error");
    }
  }
  return (
    <form
      className="order-panel account-form"
      aria-label={title}
      onSubmit={submit}
      onChange={() => setStatus("idle")}
      aria-busy={status === "busy"}
    >
      <h2>{title}</h2>
      <fieldset disabled={status === "busy"} className="account-fields">
        {children}
        <button className="action" type="submit">
          {status === "busy" ? (zh ? "保存中…" : "Saving…") : zh ? "保存" : "Save"}
        </button>
      </fieldset>
      <span className="account-toast" role="status">
        {status === "saved" ? (zh ? "已保存" : "Saved") : ""}
      </span>
      {status === "error" && (
        <p className="form-error" role="alert">
          {failure ||
            (zh
              ? "保存失败。请检查输入并重试。"
              : "Could not save. Check your entries and try again.")}
        </p>
      )}
    </form>
  );
}
export function value(data: FormData, key: string) {
  return String(data.get(key) ?? "").trim();
}

const themes = [
  ["History", "历史"],
  ["Hutong", "胡同"],
  ["Food", "美食"],
  ["Art", "艺术"],
  ["Nature", "自然"],
  ["Nightlife", "夜生活"],
];
const paces = [
  ["relaxed", "轻松"],
  ["balanced", "适中"],
  ["packed", "紧凑"],
];
const budgets = [
  ["low", "经济"],
  ["medium", "标准"],
  ["high", "宽裕"],
];
const groups = [
  ["solo", "独自出行"],
  ["couple", "双人"],
  ["family", "家庭"],
  ["friends", "朋友"],
];

export function ProfileForms({
  profile,
  update,
  visitor,
}: {
  profile: Profile;
  update: (v: Profile) => void;
  visitor: boolean;
}) {
  const auth = useBetaAuth();
  const { locale, setLocale } = useLanguage();
  const zh = locale === "zh";
  async function save(
    fields: Partial<
      Pick<
        Profile,
        | "display_name"
        | "bio"
        | "locale"
        | "timezone"
        | "travel_interests"
        | "travel_pace"
        | "budget_tier"
        | "group_type"
      >
    >,
  ) {
    if (!auth?.client) throw Error();
    const { data, error } = await auth.client
      .from("profiles")
      .update(fields)
      .eq("id", profile.id)
      .select(
        "id,display_name,bio,locale,timezone,created_at,travel_interests,travel_pace,budget_tier,group_type",
      )
      .single();
    if (error || !data) throw Error();
    update(data as Profile);
  }
  function select(
    name: "travel_pace" | "budget_tier" | "group_type",
    title: string,
    options: string[][],
  ) {
    return (
      <label className="booking-field">
        {title}
        <select name={name} defaultValue={profile[name]}>
          {options.map(([en, cn]) => (
            <option key={en} value={en}>
              {zh ? cn : en}
            </option>
          ))}
        </select>
      </label>
    );
  }
  return (
    <>
      <AccountForm
        title={zh ? "个人资料" : "Personal details"}
        save={(d) =>
          save({
            display_name: value(d, "display_name"),
            ...(visitor ? { bio: value(d, "bio") } : {}),
          })
        }
      >
        <label className="booking-field">
          {zh ? "显示名称" : "Display name"}
          <input
            name="display_name"
            maxLength={24}
            defaultValue={profile.display_name}
            autoComplete="nickname"
          />
        </label>
        {visitor && (
          <label className="booking-field">
            {zh ? "个人简介（选填）" : "Bio (optional)"}
            <textarea name="bio" maxLength={500} defaultValue={profile.bio} />
          </label>
        )}
      </AccountForm>
      {visitor && (
        <details className="account-more">
          <summary>{zh ? "更多信息（旅行偏好）" : "More details (travel preferences)"}</summary>
          <AccountForm
            title={zh ? "旅行偏好" : "Travel preferences"}
          save={async (d) => {
            const language = value(d, "locale") === "zh" ? "zh" : "en";
            await save({
              travel_interests: d.getAll("interest").map(String),
              travel_pace: value(d, "travel_pace"),
              budget_tier: value(d, "budget_tier"),
              group_type: value(d, "group_type"),
              locale: language,
            });
            setLocale(language);
          }}
        >
          <fieldset>
            <legend>{zh ? "旅行兴趣（最多 6 项）" : "Interests (up to 6)"}</legend>
            <div className="interest-options">
              {themes.map(([en, cn]) => (
                <label key={en}>
                  <input
                    type="checkbox"
                    name="interest"
                    value={en}
                    defaultChecked={profile.travel_interests.includes(en!)}
                  />
                  {zh ? cn : en}
                </label>
              ))}
            </div>
          </fieldset>
          {select("travel_pace", zh ? "节奏" : "Pace", paces)}
          {select("budget_tier", zh ? "预算" : "Budget", budgets)}
          {select("group_type", zh ? "同行方式" : "Group", groups)}
          <label className="booking-field">
            {zh ? "语言" : "Language"}
            <select name="locale" defaultValue={profile.locale}>
              <option value="zh">中文</option>
              <option value="en">English</option>
            </select>
          </label>
          </AccountForm>
        </details>
      )}
    </>
  );
}
