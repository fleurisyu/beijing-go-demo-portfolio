import { useState } from "react";
import { useLanguage } from "@/lib/language";
import { useBetaAuth } from "@/lib/betaAuth";
import { AccountForm } from "./ProfileForms";

export interface GuideDetails {
  id: string;
  bio: string;
  university: string;
  major: string;
  grade: string;
  languages: { name: string; level: string }[];
  specialties: string[];
  service_regions: string[];
  service_items: string[];
  price_per_hour_min: number | null;
  price_per_hour_max: number | null;
  price_per_day_min: number | null;
  price_per_day_max: number | null;
  availability: string[];
  audit_status: "approved" | "pending" | "rejected";
  rating: number | null;
  review_count: number;
}
const list = (s: string) =>
  Array.from(
    new Set(
      s
        .split(/[，,、\n]/)
        .map((x) => x.trim())
        .filter(Boolean),
    ),
  );
export function GuideProfile({ guide, name }: { guide: GuideDetails; name: string }) {
  const auth = useBetaAuth();
  const zh = useLanguage().locale === "zh";
  const [draft, setDraft] = useState({
    ...guide,
    specialties: guide.specialties.join("、"),
    service_regions: guide.service_regions.join("、"),
    service_items: guide.service_items.join("、"),
    price_per_hour_min: guide.price_per_hour_min?.toString() ?? "",
    price_per_hour_max: guide.price_per_hour_max?.toString() ?? "",
    price_per_day_min: guide.price_per_day_min?.toString() ?? "",
    price_per_day_max: guide.price_per_day_max?.toString() ?? "",
  });
  const [date, setDate] = useState("");
  const change = <K extends keyof typeof draft>(key: K, val: (typeof draft)[K]) =>
    setDraft((p) => ({ ...p, [key]: val }));
  async function save(
    fields: Partial<Omit<GuideDetails, "id" | "rating" | "review_count" | "audit_status">>,
  ) {
    if (!auth?.client) throw Error();
    const { error } = await auth.client
      .from("bg_guide_profiles")
      .update(fields)
      .eq("id", guide.id)
      .select("id")
      .single();
    if (error) throw error;
  }
  const title = (cn: string, en: string) => (zh ? cn : en);
  function priceRange(min: string, max: string, unit: string) {
    const lo = min === "" ? null : Number(min);
    const hi = max === "" ? null : Number(max);
    if (lo === null && hi === null) return "";
    if (lo !== null && hi !== null) return `¥${lo}–${hi}${unit}`;
    return `¥${lo ?? hi}${unit}`;
  }
  function field(
    key: "university" | "major" | "grade" | "specialties" | "service_regions" | "service_items",
    label: string,
    max = 200,
  ) {
    return (
      <label className="booking-field">
        {label}
        <input maxLength={max} value={draft[key]} onChange={(e) => change(key, e.target.value)} />
      </label>
    );
  }
  const levels: Record<string, string> = {
    basic: title("基础", "Basic"),
    conversational: title("日常交流", "Conversational"),
    fluent: title("流利", "Fluent"),
    native: title("母语", "Native"),
  };
  const langs = draft.languages.map((l) => ({ ...l, name: l.name.trim() }));
  const dates = (
    date && !draft.availability.includes(date) ? [...draft.availability, date] : draft.availability
  )
    .slice()
    .sort();
  return (
    <>
      <AccountForm
        title={title("公开资料", "Public profile")}
        save={() => {
          if (draft.bio.trim().length < 10) {
            throw new Error(
              title("导游简介至少 10 个字。", "The guide bio needs at least 10 characters."),
            );
          }
          if (!langs.some((l) => l.name)) {
            throw new Error(title("请至少添加一门服务语言。", "Add at least one service language."));
          }
          if (!draft.university.trim()) {
            throw new Error(title("请填写学校。", "Add your university."));
          }
          return save({
            bio: draft.bio.trim(),
            university: draft.university.trim(),
            major: draft.major.trim(),
            grade: draft.grade.trim(),
            languages: langs,
            specialties: list(draft.specialties),
          });
        }}
      >
        <section className="form-group">
          <h3 className="form-group-title">
            {title("基本介绍", "Introduction")}
            <span className="field-tag field-tag-required">{title("必填", "Required")}</span>
          </h3>
          <label className="booking-field">
            {title("导游简介", "Guide bio")}
            <textarea
              maxLength={500}
              value={draft.bio}
              onChange={(e) => change("bio", e.target.value)}
            />
          </label>
        </section>
        <section className="form-group">
          <h3 className="form-group-title">
            {title("学校信息", "School")}
            <span className="field-tag field-tag-required">{title("必填", "Required")}</span>
          </h3>
          <div className="form-grid">
            {field("university", title("学校", "University"), 100)}
            {field("major", title("专业（选填）", "Major (optional)"), 100)}
            {field("grade", title("年级（选填）", "Year (optional)"), 40)}
          </div>
        </section>
        <section className="form-group">
          <h3 className="form-group-title">
            {title("擅长主题", "Specialties")}
            <span className="field-tag field-tag-optional">{title("选填", "Optional")}</span>
          </h3>
          {field(
            "specialties",
            title("用逗号分隔，例如：胡同、美食", "Comma-separated, e.g. hutong, food"),
          )}
        </section>
        <fieldset className="account-fields form-group">
          <legend>
            {title("服务语言", "Languages")}{" "}
            <span className="field-tag field-tag-required">{title("必填", "Required")}</span>
          </legend>
          {draft.languages.map((l, i) => (
            <div className="account-language" key={i}>
              <label className="booking-field">
                {title("语言", "Language")}
                <input
                  required
                  maxLength={40}
                  pattern=".*\S.*"
                  value={l.name}
                  onChange={(e) =>
                    change(
                      "languages",
                      draft.languages.map((v, j) => (j === i ? { ...v, name: e.target.value } : v)),
                    )
                  }
                />
              </label>
              <label className="booking-field">
                {title("熟练度", "Level")}
                <select
                  value={l.level}
                  onChange={(e) =>
                    change(
                      "languages",
                      draft.languages.map((v, j) =>
                        j === i ? { ...v, level: e.target.value } : v,
                      ),
                    )
                  }
                >
                  {Object.entries(levels).map(([k, v]) => (
                    <option key={k} value={k}>
                      {v}
                    </option>
                  ))}
                </select>
              </label>
              <button
                type="button"
                className="text-action"
                onClick={() =>
                  change(
                    "languages",
                    draft.languages.filter((_, j) => j !== i),
                  )
                }
              >
                {title("移除", "Remove")}
              </button>
            </div>
          ))}
          <button
            type="button"
            className="action action-secondary"
            disabled={langs.length >= 12}
            onClick={() =>
              change("languages", [...draft.languages, { name: "", level: "conversational" }])
            }
          >
            {title("添加语言", "Add language")}
          </button>
        </fieldset>
      </AccountForm>
      <AccountForm
        title={title("服务设置", "Service settings")}
        save={async () => {
          await save({
            service_regions: list(draft.service_regions),
            service_items: list(draft.service_items),
            price_per_hour_min: draft.price_per_hour_min === "" ? null : Number(draft.price_per_hour_min),
            price_per_hour_max: draft.price_per_hour_max === "" ? null : Number(draft.price_per_hour_max),
            price_per_day_min: draft.price_per_day_min === "" ? null : Number(draft.price_per_day_min),
            price_per_day_max: draft.price_per_day_max === "" ? null : Number(draft.price_per_day_max),
            availability: dates,
          });
          change("availability", dates);
          setDate("");
        }}
      >
        <section className="form-group">
          <h3 className="form-group-title">
            {title("服务范围", "Service area")}
            <span className="field-tag field-tag-optional">{title("选填", "Optional")}</span>
          </h3>
          {field("service_regions", title("服务区域（逗号分隔）", "Service areas (comma-separated)"))}
          {field(
            "service_items",
            title("服务项目（逗号分隔，选填）", "Services (comma-separated, optional)"),
          )}
        </section>
        <section className="form-group">
          <h3 className="form-group-title">
            {title("价格区间", "Price range")}
            <span className="field-tag field-tag-optional">{title("选填", "Optional")}</span>
          </h3>
          <div className="price-grid">
            <div className="form-grid">
              {([
                ["price_per_hour_min", title("每小时最低（元）", "Hourly min (CNY)")],
                ["price_per_hour_max", title("每小时最高（元）", "Hourly max (CNY)")],
              ] as const).map(([key, label]) => (
                <label key={key} className="booking-field">
                  {label}
                  <input
                    type="number"
                    step="10"
                    min="0"
                    max="99999999.99"
                    value={draft[key]}
                    onChange={(e) => change(key, e.target.value)}
                  />
                </label>
              ))}
            </div>
            <div className="form-grid">
              {([
                ["price_per_day_min", title("每天最低（元）", "Daily min (CNY)")],
                ["price_per_day_max", title("每天最高（元）", "Daily max (CNY)")],
              ] as const).map(([key, label]) => (
                <label key={key} className="booking-field">
                  {label}
                  <input
                    type="number"
                    step="10"
                    min="0"
                    max="99999999.99"
                    value={draft[key]}
                    onChange={(e) => change(key, e.target.value)}
                  />
                </label>
              ))}
            </div>
          </div>
        </section>
        <section className="form-group">
          <h3 className="form-group-title">
            {title("可约日期", "Available dates")}
            <span className="field-tag field-tag-optional">{title("选填", "Optional")}</span>
          </h3>
          <label className="booking-field">
            {title("日期", "Date")}
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <button
            type="button"
            disabled={!date || draft.availability.includes(date) || dates.length > 120}
            className="action action-secondary"
            onClick={() => {
              change("availability", dates);
              setDate("");
            }}
          >
            {title("添加日期", "Add date")}
          </button>
          {draft.availability.map((d) => (
            <button
              type="button"
              className="text-action"
              key={d}
              onClick={() =>
                change(
                  "availability",
                  draft.availability.filter((x) => x !== d),
                )
              }
            >
              {title("移除", "Remove")} {d}
            </button>
          ))}
        </section>
      </AccountForm>
      <section className="order-panel space-y-3">
        <h2>{title("游客看到的样子", "Traveler preview")}</h2>
        <h3 className="card-title">{name}</h3>
        <p>{[draft.university, draft.major, draft.grade].filter(Boolean).join(" · ")}</p>
        <p>{draft.bio || title("尚未填写导游简介", "No guide bio yet")}</p>
        <p>
          {langs
            .filter((l) => l.name)
            .map((l) => l.name + " · " + (levels[l.level] ?? l.level))
            .join(" / ")}
        </p>
        <p>
          {[
            ...list(draft.specialties),
            ...list(draft.service_regions),
            ...list(draft.service_items),
          ].join(" · ")}
        </p>
        <p>
          {[
            priceRange(draft.price_per_hour_min, draft.price_per_hour_max, title("/小时", "/hour")),
            priceRange(draft.price_per_day_min, draft.price_per_day_max, title("/天", "/day")),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        {dates.length > 0 && (
          <p>
            {title("可约", "Available")} · {dates.join(" · ")}
          </p>
        )}
        <p>
          {guide.rating ?? title("暂无评分", "Unrated")} · {guide.review_count}{" "}
          {title("条评价", "reviews")}
        </p>
      </section>
    </>
  );
}
