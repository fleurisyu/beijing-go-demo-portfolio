import { useEffect, useId, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { Link } from "react-router";
import { ToolCallsPanel } from "@/components/ai/ToolCallsPanel";
import { DestinationPicker } from "@/components/ai/DestinationPicker";
import { BetaSavePlan } from "@/components/BetaSavePlan";
import { MapCanvas } from "@/components/map/MapCanvas";
import { TravelLegs } from "@/components/map/TravelLegs";
import { EmptyState, StepBar } from "@/components/ui-kit";
import { phase2 } from "@/content/phase2";
import { betaCopy } from "@/content/beta";
import { guideRequests } from "@/content/guideRequests";
import { adjustPlan } from "@/lib/ai/adjustPlan";
import { orderByDistance } from "@/lib/ai/destinations";
import { requestAiPlan, type AiPlanResult } from "@/lib/ai/aiPlanClient";
import { budgetTier, groupTier, isBudgetRange, isGroupSize, maxWishLength, normalizeWish } from "@/lib/ai/preferences";
import type { AiPlanCustomPreferences } from "@/lib/ai/types";
import { poiById, specialties } from "@/lib/aiPlan";
import { tripForGuide } from "@/lib/guideRequests";
import { useBetaAuth } from "@/lib/betaAuth";
import { betaEnabled } from "@/lib/betaConfig";
import { fill, useLanguage } from "@/lib/language";
import { savePlan } from "@/lib/storage";
import type { AiPlan, AiPlanInput, Destination, Specialty } from "@/types";
import { usePageTitle } from "./Placeholder";

type FormInput = Omit<AiPlanInput, "budget" | "group"> & {
  budget: AiPlanInput["budget"] | "custom";
  group: AiPlanInput["group"] | "custom";
};

const initialInput: FormInput = {
  interests: ["History"],
  days: 1,
  pace: "balanced",
  budget: "medium",
  group: "solo",
};

const dayOptions = [1, 2, 3] as const;
const paceOptions = ["relaxed", "balanced", "packed"] as const;
const budgetOptions = ["low", "medium", "high", "custom"] as const;
const groupOptions = ["solo", "couple", "family", "friends", "custom"] as const;
type PlanRequest = {
  input: AiPlanInput;
  custom: AiPlanCustomPreferences;
  variant: number;
  adjust?: "new_activities";
  previous?: AiPlan;
};
type CustomError = "budgetRange" | "groupSize" | "wish";

function wholeNumber(text: string) {
  return /^\d+$/.test(text.trim()) ? Number(text.trim()) : undefined;
}
type PlanResult = Exclude<AiPlanResult, { state: "error" }>;
type FailedRequest = { job: PlanRequest; issue?: Extract<AiPlanResult, { state: "error" }> };

export function AiPlan() {
  const accessToken = useBetaAuth()?.session?.access_token;
  const { copy, locale } = useLanguage();
  const aiCopy = phase2[locale];
  const [input, setInput] = useState(initialInput);
  const [destinations, setDestinations] = useState<Destination[]>([]);
  const [autoOrder, setAutoOrder] = useState(true);
  const [spread, setSpread] = useState<"once" | "split">("once");
  const [placeQuery, setPlaceQuery] = useState("");
  const [origin, setOrigin] = useState<Destination>();
  const [originQuery, setOriginQuery] = useState("");
  const [placeError, setPlaceError] = useState(false);
  const [custom, setCustom] = useState({ min: "", max: "", count: "", wish: "" });
  const [customErrors, setCustomErrors] = useState<CustomError[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [itinerary, setItinerary] = useState<{ result: PlanResult; job: PlanRequest } | null>(null);
  const [failed, setFailed] = useState<FailedRequest | null>(null);
  const pending = useRef<AbortController | null>(null);
  const result = itinerary?.result;
  const plan = result?.plan;
  const [activeDay, setActiveDay] = useState(0);
  const [saveStatus, setSaveStatus] = useState<"saved" | "saveFailed" | null>(null);
  const [adjustOpen, setAdjustOpen] = useState(false);
  const resultHeading = useRef<HTMLHeadingElement>(null);
  const preferencesHeading = useRef<HTMLLegendElement>(null);
  const minBudgetField = useRef<HTMLInputElement>(null);
  const groupSizeField = useRef<HTMLInputElement>(null);
  const wishField = useRef<HTMLInputElement>(null);
  const dayGroup = useId();
  const formId = useId();
  usePageTitle(copy.plan);

  useEffect(() => () => pending.current?.abort(), []);

  useEffect(() => {
    if (!loading) return;
    const phaseTwo = window.setTimeout(() => setProgress(1), 400);
    const phaseThree = window.setTimeout(() => setProgress(2), 800);
    return () => {
      window.clearTimeout(phaseTwo);
      window.clearTimeout(phaseThree);
    };
  }, [loading]);

  useEffect(() => {
    if (failed?.issue?.error === "bad_request") preferencesHeading.current?.focus();
  }, [failed]);

  useEffect(() => {
    if (plan) resultHeading.current?.focus();
  }, [plan]);

  useEffect(() => {
    if (saveStatus !== "saved") return;
    const timer = window.setTimeout(() => setSaveStatus(null), 2500);
    return () => window.clearTimeout(timer);
  }, [saveStatus]);

  function setOption<K extends keyof FormInput>(key: K, value: FormInput[K]) {
    setInput((current) => ({ ...current, [key]: value }));
    if (key === "budget" || key === "group") {
      const error = key === "budget" ? "budgetRange" : "groupSize";
      setCustomErrors((current) => current.filter((item) => item !== error));
    }
    setFailed(null);
  }

  function setCustomValue(field: keyof typeof custom, value: string, error: CustomError) {
    setCustom((current) => ({ ...current, [field]: value }));
    setCustomErrors((current) => current.filter((item) => item !== error));
    setFailed(null);
  }

  function toggleInterest(interest: Specialty) {
    setInput((current) => ({
      ...current,
      interests: current.interests.includes(interest)
        ? current.interests.filter((item) => item !== interest)
        : [...current.interests, interest],
    }));
    setFailed(null);
  }

  async function start(job: PlanRequest) {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    setProgress(0);
    setFailed(null);
    setSaveStatus(null);
    setItinerary(null);
    setLoading(true);

    try {
      const next = await requestAiPlan(job.input, job.variant, controller.signal, job.custom, accessToken, locale,
        job.adjust, job.previous);
      if (controller.signal.aborted) return;
      if (next.state === "error") {
        setFailed({ job, issue: next });
      } else {
        setItinerary({ result: next, job: { input: job.input, custom: job.custom, variant: job.variant } });
        setActiveDay(0);
        setAdjustOpen(false);
      }
    } catch {
      if (!controller.signal.aborted) setFailed({ job });
    } finally {
      pending.current = null;
      if (!controller.signal.aborted) setLoading(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (originQuery.trim() || placeQuery.trim() || destinations.length > input.days * 3) {
      setPlaceError(true);
      return;
    }
    const range = { min: wholeNumber(custom.min), max: wholeNumber(custom.max) };
    const count = wholeNumber(custom.count);
    const budgetRange = input.budget === "custom" && isBudgetRange(range) ? range : undefined;
    const groupSize = input.group === "custom" && isGroupSize(count) ? count : undefined;
    const wish = normalizeWish(custom.wish);
    const errors: CustomError[] = [];
    if (input.budget === "custom" && !budgetRange) errors.push("budgetRange");
    if (input.group === "custom" && groupSize === undefined) errors.push("groupSize");
    if (wish.length > maxWishLength) errors.push("wish");
    setCustomErrors(errors);
    if (errors.length) {
      const first = errors[0] === "budgetRange" ? minBudgetField : errors[0] === "groupSize" ? groupSizeField : wishField;
      first.current?.focus();
      return;
    }

    void start({
      input: {
        ...input,
        budget: budgetRange ? budgetTier(budgetRange) : input.budget === "custom" ? "medium" : input.budget,
        group: groupSize !== undefined ? groupTier(groupSize) : input.group === "custom" ? "solo" : input.group,
      },
      custom: {
        ...(destinations.length ? {
          destinations: autoOrder ? orderByDistance(destinations, origin) : destinations,
          ...(destinations.length < input.days ? { destinationSpread: spread } : {}),
        } : {}),
        ...(budgetRange ? { budgetRange } : {}),
        ...(groupSize !== undefined ? { groupSize } : {}),
        ...(wish ? { wish } : {}),
      },
      variant: failed?.job.variant ?? 0,
    });
  }

  function adjust() {
    setItinerary(null);
    setSaveStatus(null);
    setAdjustOpen(false);
    window.requestAnimationFrame(() => preferencesHeading.current?.focus());
  }

  function applyAdjust(kindOfChange: "less_walking" | "slower") {
    if (!itinerary) return;
    setItinerary({
      result: { ...itinerary.result, plan: adjustPlan(itinerary.result.plan, kindOfChange, locale) },
      job: itinerary.job,
    });
    setAdjustOpen(false);
    setSaveStatus(null);
  }

  function adjustActivities() {
    if (!itinerary) return;
    setAdjustOpen(false);
    void start({
      input: itinerary.job.input,
      custom: itinerary.job.custom,
      variant: itinerary.job.variant,
      adjust: "new_activities",
      previous: itinerary.result.plan,
    });
  }

  function selectDay(event: KeyboardEvent<HTMLButtonElement>, index: number, count: number) {
    const positions: Record<string, number> = {
      ArrowRight: (index + 1) % count,
      ArrowLeft: (index - 1 + count) % count,
      Home: 0,
      End: count - 1,
    };
    const next = positions[event.key];
    if (next === undefined || !Object.hasOwn(positions, event.key)) return;
    event.preventDefault();
    setActiveDay(next);
    document.getElementById(`${dayGroup}-tab-${next}`)?.focus();
  }

  const stages = [copy.preferences, copy.building, copy.itinerary];
  const loadingMessages = [copy.reading, copy.matching, copy.buildingDays];
  const day = plan?.days[activeDay];
  const guideCopy = guideRequests[locale];
  const failureCopy = {
    bad_request: aiCopy.badRequest,
    payload_too_large: aiCopy.largeRequest,
    method_not_allowed: aiCopy.methodError,
  };
  const shownPreferences = itinerary?.job.custom;
  const shownRange = shownPreferences?.budgetRange;
  const amountRange = shownRange
    ? shownRange.min.toLocaleString(locale) + "–" + shownRange.max.toLocaleString(locale) : null;
  const budgetIssue = customErrors.includes("budgetRange");
  const groupIssue = customErrors.includes("groupSize");
  const wishIssue = customErrors.includes("wish");
  const wishDescription = wishIssue ? formId + "-wish-error" : undefined;
  const activeIssue = failed?.issue;
  const interestIssue = activeIssue?.fields.includes("interests");
  const fallbackNote = result?.state === "fallback" && (
    result.reason === "quota_exceeded" ? aiCopy.quotaExceeded
    : result.reason === "global_quota_exceeded" || result.reason === "daily_budget_exceeded" ? aiCopy.siteDailyLimit
    : result.reason === "monthly_budget_exceeded" ? aiCopy.siteMonthlyLimit
    : result.reason === "auth_required" ? aiCopy.aiSignInRequired
    : result.reason === "quota_unavailable" ? aiCopy.quotaUnavailable
    : result.reason === "config_missing" ? aiCopy.configMissing : null
  );

  return (
    <div className="planner">
      <header className="planner-heading">
        <div>
          <h1 className="page-title">{copy.plan}</h1>
          {!betaEnabled && <p>{copy.planIntro}</p>}
        </div>
        {!betaEnabled && <p className="planner-note">{aiCopy.itineraryNote}</p>}
      </header>
      <StepBar steps={stages} current={loading ? 1 : plan ? 2 : 0} />

      {loading ? (
        <section className="planner-panel space-y-4" aria-busy="true">
          <p role="status">{loadingMessages[progress]}</p>
          <div className="skeleton skeleton-heading" aria-hidden="true" />
          <div className="skeleton skeleton-card" aria-hidden="true" />
        </section>
      ) : itinerary && plan ? (
        <section className="planner-result">
          <div className="planner-panel space-y-4">
            <h2 ref={resultHeading} tabIndex={-1} className="card-title">{copy.planReady}</h2>
            {result?.state === "ok" && <p>{aiCopy.llmResult}</p>}
            {result?.state === "fallback" && (
              <div className="planner-note" role="status">
                <p>{shownPreferences?.destinations?.length ? aiCopy.selectedLocal : result.reason === "local_only" ? aiCopy.localPlan : aiCopy.fallback}</p>
                {fallbackNote && <p>{fallbackNote}</p>}
              </div>
            )}
            <div className="day-tabs" role="tablist" aria-label={copy.planGroup}>
              {plan.days.map((_, index) => (
                <button key={index} type="button" role="tab" id={`${dayGroup}-tab-${index}`}
                  aria-selected={activeDay === index} aria-controls={`${dayGroup}-panel`}
                  tabIndex={activeDay === index ? 0 : -1} onClick={() => setActiveDay(index)}
                  onKeyDown={(event) => selectDay(event, index, plan.days.length)}>
                  {fill(copy.dayLabel, index + 1)}
                </button>
              ))}
            </div>
            <div role="tabpanel" id={`${dayGroup}-panel`} tabIndex={0}
              aria-labelledby={`${dayGroup}-tab-${activeDay}`}>
              {day?.items.length ? (
                <ol className="itinerary-list">
                  {day.items.map((item) => {
                    const poi = poiById.get(item.poiId);
                    return (
                      <li key={item.poiId}>
                        <time dateTime={item.start}>{item.start}</time>
                        <div>
                          <h3>{locale === "zh" && poi ? poi.name_cn : item.name}</h3>
                          {locale === "en" && poi && <p lang="zh-CN">{poi.name_cn} · {poi.pinyin}</p>}
                          <p>{fill(copy.minutes, item.durationMin)} · {
                            item.transport === "walk" ? copy.walk : item.transport === "metro" ? copy.metro : item.transport === "transfer" ? aiCopy.transfer : item.transport
                          }</p>
                          {item.activity && <p>{item.activity}</p>}
                        </div>
                      </li>
                    );
                  })}
                </ol>
              ) : <EmptyState title={aiCopy.freeDay}>
                <button type="button" className="action" onClick={adjust}>{copy.adjust}</button>
              </EmptyState>}
            </div>
            {betaEnabled && day && <TravelLegs day={day} origin={origin} />}
            <MapCanvas days={plan.days} activeDay={activeDay} origin={origin} />
            {betaEnabled && <p className="planner-note">{aiCopy.itineraryNote}</p>}
          </div>
          <aside className="planner-panel planner-aside space-y-4">
            <h2 className="card-title">{copy.why}</h2>
            <p>{result?.state === "ok" ? plan.rationale : shownPreferences?.destinations?.length ? plan.rationale : plan.input.interests.length ? copy.whyBody : copy.fallback}</p>
            {(amountRange || shownPreferences?.groupSize || shownPreferences?.wish) && (
              <ul className="space-y-1">
                {amountRange && <li>{fill(aiCopy.resultBudget, amountRange)}</li>}
                {shownPreferences?.groupSize && <li>{fill(aiCopy.resultGroup, shownPreferences.groupSize)}</li>}
                {shownPreferences?.wish && <li className="break-words">{fill(aiCopy.resultWish, shownPreferences.wish)}</li>}
              </ul>
            )}
            <ToolCallsPanel meta={result?.meta} requestId={result?.state === "fallback" ? result.requestId : undefined} />
            <div className="planning-actions">
              <Link className="action" to="/guides" state={{ guideTrip: tripForGuide(plan, itinerary.job.custom) }}>
                {betaEnabled ? copy.browseGuides : guideCopy.invite}
              </Link>
              <Link className="action action-secondary" to="/guide-requests?tab=travellers"
                state={{ guideTrip: tripForGuide(plan, itinerary.job.custom) }}>
                {betaEnabled ? betaCopy[locale].consultationTitle : guideCopy.recruit}
              </Link>
              {betaEnabled ? <BetaSavePlan key={plan.plan_id} plan={plan} preferences={itinerary.job.custom} /> : (
                <button type="button" className="action action-secondary"
                  onClick={() => setSaveStatus(savePlan(plan) ? "saved" : "saveFailed")}>
                  {copy.save}
                </button>
              )}
              <button type="button" className="action action-secondary" onClick={adjust}>{copy.adjust}</button>
              <button type="button" className="action action-secondary" aria-expanded={adjustOpen}
                onClick={() => setAdjustOpen((value) => !value)}>
                {aiCopy.adjustOpen}
              </button>
            </div>
            {adjustOpen && (
              <div className="planner-note space-y-2" role="group" aria-label={aiCopy.adjustOpen}>
                <div className="planning-actions">
                  <button type="button" className="action action-secondary" onClick={() => applyAdjust("less_walking")}>
                    {aiCopy.adjustLessWalking}
                  </button>
                  <button type="button" className="action action-secondary" onClick={() => applyAdjust("slower")}>
                    {aiCopy.adjustSlower}
                  </button>
                  <button type="button" className="action action-secondary" onClick={adjustActivities}>
                    {aiCopy.adjustNewActivities}
                  </button>
                </div>
                <p className="text-muted-foreground">{aiCopy.adjustQuotaNote}</p>
              </div>
            )}
            {saveStatus && <p role={saveStatus === "saved" ? "status" : "alert"}>{copy[saveStatus]}</p>}
          </aside>
        </section>
      ) : (
        <form className="planner-panel planning-form" onSubmit={submit}>
          {betaEnabled && (
            <div className="trip-places">
              <DestinationPicker origin limit={1} query={originQuery} value={origin ? [origin] : []}
                onQuery={text => { setOriginQuery(text); setPlaceError(false); }}
                onChange={places => { setOrigin(places[0]); setPlaceError(false); }} />
              <DestinationPicker value={destinations} query={placeQuery} limit={input.days * 3}
                onQuery={text => { setPlaceQuery(text); setPlaceError(false); }}
                onChange={places => { setDestinations(places); setPlaceError(false); }} />
            </div>
          )}
          {destinations.length > 1 && <label className="booking-field">
            {locale === "zh" ? "参观顺序" : "Visit order"}
            <select value={autoOrder ? "distance" : "manual"} onChange={event => setAutoOrder(event.target.value === "distance")}>
              <option value="distance">{locale === "zh" ? "按地点距离，少走回头路" : "Minimize distance between stops"}</option>
              <option value="manual">{locale === "zh" ? "按我排列的顺序" : "Keep my order"}</option>
            </select>
          </label>}
          {destinations.length > 0 && destinations.length < input.days && (
            <fieldset className="space-y-2">
              <legend>{aiCopy.spreadLabel}</legend>
              <div className="interest-options">
                {(["once", "split"] as const).map((value) => (
                  <label key={value}>
                    <input type="radio" name={formId + "-spread"} checked={spread === value}
                      onChange={() => setSpread(value)} />
                    {value === "once" ? aiCopy.spreadOnce : aiCopy.spreadSplit}
                  </label>
                ))}
              </div>
            </fieldset>
          )}
          {placeError && <p role="alert" className="form-error">{(originQuery.trim() || placeQuery.trim()) ? aiCopy.pendingPlace : aiCopy.stopLimit}</p>}
          <fieldset>
            <legend ref={preferencesHeading} tabIndex={-1}>{copy.interests}</legend>
            <p className="text-muted-foreground">{copy.interestHint}</p>
            {interestIssue && <p role="alert" className="form-error">{aiCopy.badRequest}</p>}
            <div className="interest-options">
              {specialties.map((theme) => (
                <label key={theme}>
                  <input type="checkbox" checked={input.interests.includes(theme)}
                    onChange={() => toggleInterest(theme)} />
                  {copy[theme]}
                </label>
              ))}
            </div>
          </fieldset>
          <div className="planner-fields">
            <label>{copy.days}
              <select value={input.days} onChange={(event) =>
                setOption("days", dayOptions.find((value) => String(value) === event.target.value) ?? 1)}>
                {dayOptions.map((value) => <option key={value} value={value}>{fill(copy.dayCount, value)}</option>)}
              </select>
            </label>
            <label>{copy.pace}
              <select value={input.pace} onChange={(event) =>
                setOption("pace", paceOptions.find((value) => value === event.target.value) ?? "balanced")}>
                {paceOptions.map((value) => <option key={value} value={value}>{copy[value]}</option>)}
              </select>
            </label>
            <label>{copy.budget}
              <select value={input.budget} onChange={(event) =>
                setOption("budget", budgetOptions.find((value) => value === event.target.value) ?? "medium")}>
                {budgetOptions.map((value) => (
                  <option key={value} value={value}>{value === "custom" ? aiCopy.custom : copy[value]}</option>
                ))}
              </select>
            </label>
            <label>{copy.group}
              <select value={input.group} onChange={(event) =>
                setOption("group", groupOptions.find((value) => value === event.target.value) ?? "solo")}>
                {groupOptions.map((value) => (
                  <option key={value} value={value}>{value === "custom" ? aiCopy.custom : copy[value]}</option>
                ))}
              </select>
            </label>
          </div>
          {input.budget === "custom" && (
            <fieldset className="space-y-2">
              <legend>{aiCopy.budgetPerPerson}</legend>
              <div className="planner-fields search-controls">
                <label>{aiCopy.budgetMin}
                  <input ref={minBudgetField} className="block mt-1 font-normal" inputMode="numeric"
                    value={custom.min} onChange={(event) => setCustomValue("min", event.target.value, "budgetRange")}
                    aria-invalid={budgetIssue}
                    aria-describedby={budgetIssue ? formId + "-budget-error" : undefined} />
                </label>
                <label>{aiCopy.budgetMax}
                  <input className="block mt-1 font-normal" inputMode="numeric"
                    value={custom.max} onChange={(event) => setCustomValue("max", event.target.value, "budgetRange")}
                    aria-invalid={budgetIssue}
                    aria-describedby={budgetIssue ? formId + "-budget-error" : undefined} />
                </label>
              </div>
              {budgetIssue && <p id={formId + "-budget-error"} role="alert" className="form-error">{aiCopy.budgetError}</p>}
            </fieldset>
          )}
          {input.group === "custom" && (
            <div className="planner-fields search-controls">
              <label>{aiCopy.travelerCount}
                <input ref={groupSizeField} className="block mt-1 font-normal" inputMode="numeric"
                  value={custom.count} onChange={(event) => setCustomValue("count", event.target.value, "groupSize")}
                  aria-invalid={groupIssue}
                  aria-describedby={groupIssue ? formId + "-group-error" : undefined} />
              </label>
              {groupIssue && <p id={formId + "-group-error"} role="alert" className="form-error">{aiCopy.travelerCountError}</p>}
            </div>
          )}
          <div className="planner-fields search-controls trip-wish">
            <label>{betaEnabled ? aiCopy.experienceLabel : aiCopy.wishLabel}
              <input ref={wishField} className="block mt-1 font-normal" value={custom.wish} maxLength={maxWishLength}
                placeholder={betaEnabled ? aiCopy.experienceExample : aiCopy.wishPlaceholder}
                onChange={(event) => setCustomValue("wish", event.target.value, "wish")}
                aria-invalid={wishIssue} aria-describedby={wishDescription} />
            </label>
            {wishIssue && <p id={formId + "-wish-error"} role="alert" className="form-error col-start-1">{aiCopy.wishError}</p>}
          </div>
          {failed && !interestIssue && (
            <p role="alert">{activeIssue ? failureCopy[activeIssue.error] : copy.planError}</p>
          )}
          {activeIssue?.requestId && <p>{aiCopy.requestId} <code>{activeIssue.requestId}</code></p>}
          <button type="submit" className="action">{failed ? copy.retry : copy.generate}</button>
        </form>
      )}
    </div>
  );
}
