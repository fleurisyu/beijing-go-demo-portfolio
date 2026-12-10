import { destinationDays, orderByDistance, planSelectedDestinations } from "../lib/ai/destinations";
import { adjustPlan } from "../lib/ai/adjustPlan";
// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import requestPlan from "../../netlify/functions/ai-plan";
import { LLM_MAX_REQUEST_BYTES } from "../../netlify/functions/_lib/config";
import { buildAiPlan } from "../lib/aiPlan";
import { requestAiPlan } from "../lib/ai/aiPlanClient";
import { itineraryMapData } from "../lib/map/itinerary";
import { tripFromState } from "../lib/guideRequests";
import type { AiPlan, AiPlanInput, Destination } from "../types";

const http = vi.fn<typeof fetch>();
const userId = "7f3c2a1e-9b4d-4c2a-8f1e-2d6a0b9c4e11";
const token = "signed.visitor.token";
const input = {
  interests: ["History"], days: 1, pace: "balanced", budget: "medium",
  group: "solo", locale: "en",
};

function submit(body: unknown = input, accessToken = token) {
  return requestPlan(new Request("https://preview.example/api/ai-plan", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: "Bearer " + accessToken },
    body: JSON.stringify(body),
  }));
}

function admit(status = "allowed", remaining = 4) {
  return http.mockResolvedValueOnce(Response.json({ id: userId }))
    .mockResolvedValueOnce(Response.json([{ status, remaining, budget_warning: false }]));
}

function toolResponse(args = '{"tags":["History"],"limit":3}') {
  return Response.json({
    choices: [{ message: { tool_calls: [
      { id: "call_1", type: "function", function: { name: "search_pois", arguments: args } },
    ] } }],
    usage: { prompt_tokens: 15, completion_tokens: 12 },
  });
}

function planResponse(poiId = "p-01") {
  return Response.json({
    choices: [{ message: { content: JSON.stringify({
      days: [{ items: [
        { poiId, name: "Forbidden City", start: "09:00", durationMin: 90, activity: "Explore the courtyards.", transport: "walk" },
        { poiId: "p-04", name: "Jingshan Park", start: "11:00", durationMin: 60, activity: "Walk up to a viewpoint.", transport: "walk" },
      ] }], rationale: "The stops are near each other.",
    }) } }],
    usage: { prompt_tokens: 20, completion_tokens: 75 },
  });
}

describe("Beta itinerary function", () => {
  beforeEach(() => {
    http.mockReset();
    vi.stubGlobal("fetch", http);
    vi.spyOn(console, "info").mockImplementation(() => {});
    vi.stubEnv("VITE_AI_PLANNING_ENABLED", "true");
    vi.stubEnv("BETA_AI_ENABLED", "true");
    vi.stubEnv("LLM_API_KEY", "sk-fixture-llm-key");
    vi.stubEnv("LLM_TIMEOUT_MS", "");
    vi.stubEnv("LLM_MAX_TOKENS", "");
    vi.stubEnv("AI_DAILY_LIMIT", "");
    vi.stubEnv("TOOL_TIMEOUT_MS", "");
    vi.stubEnv("AI_SITE_DAILY_LIMIT", "");
    vi.stubEnv("PUBLIC_PROJECT_URL", "https://aaaaaaaaaaaaaaaaaaaa.supabase.co");
    vi.stubEnv("PUBLIC_PROJECT_KEY", "sb_publishable_fixture");
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });

  it("uses local planning without contacting quota or model services by default", async () => {
    vi.stubEnv("VITE_AI_PLANNING_ENABLED", "");
    vi.stubEnv("BETA_AI_ENABLED", "");
    const local = await requestAiPlan({
      interests: ["History"], days: 1, pace: "balanced", budget: "medium", group: "solo",
    }, 0, new AbortController().signal, { wish: "想去什刹海" });
    expect(local).toMatchObject({ state: "fallback", reason: "local_only" });
    if (local.state === "fallback") {
      expect(local.plan.days[0]?.items[0]?.poiId).toBe("p-05");
    }
    await expect((await submit()).json()).resolves.toMatchObject({
      status: "fallback", fallbackReason: "local_only", plan: null, meta: { quotaRemaining: -1 },
    });
    expect(http).not.toHaveBeenCalled();
  });

  it("rejects invalid preferences and keeps the upstream idle when configuration is missing", async () => {
    const invalid = await submit({ ...input, pace: "invalid" });
    expect(invalid.status).toBe(400);
    expect(invalid.headers.get("x-request-id")).toBeTruthy();
    vi.stubEnv("LLM_API_KEY", "");
    const offline = await submit();
    expect(offline.status).toBe(200);
    await expect(offline.json()).resolves.toMatchObject({ status: "fallback", fallbackReason: "config_missing" });
    expect(http).not.toHaveBeenCalled();
  });

  it("logs the invalid configuration field without logging the value", async () => {
    const invalidKey = "truncated-supabase-key";
    vi.stubEnv("PUBLIC_PROJECT_KEY", invalidKey);
    await expect((await submit()).json()).resolves.toMatchObject({ status: "fallback", fallbackReason: "config_missing" });
    expect(http).not.toHaveBeenCalled();
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining('"errorCode":"CONFIG_SUPABASE_KEY"'));
    expect(console.info).toHaveBeenCalledWith(expect.not.stringContaining(invalidKey));
  });

  it("reserves quota first and reports the tool call on a valid route", async () => {
    const custom = {
      budgetRange: { min: 150, max: 320 },
      groupSize: 5,
      wish: "Visit the Forbidden City with my private note",
    };
    admit().mockResolvedValueOnce(toolResponse()).mockResolvedValueOnce(planResponse());
    const reply = await submit({ ...input, ...custom });
    expect(reply.status).toBe(200);
    await expect(reply.json()).resolves.toMatchObject({
      status: "ok", plan: { days: [{ items: [{ poiId: "p-01" }, { poiId: "p-04" }] }] },
      meta: { source: "llm", quotaRemaining: 4, toolCalls: [{ name: "search_pois", status: "ok" }] },
    });
    expect(new URL(String(http.mock.calls[0]?.[0])).pathname).toBe("/auth/v1/user");
    expect(new Headers(http.mock.calls[0]?.[1]?.headers).get("authorization")).toBe("Bearer " + token);
    expect(new URL(String(http.mock.calls[1]?.[0])).pathname).toBe("/rest/v1/rpc/reserve_my_plan");
    const quotaArgs = JSON.parse(String(http.mock.calls[1]?.[1]?.body));
    expect(quotaArgs).toEqual({ p_user_limit: 5, p_site_limit: 100 });
    const modelRequests = http.mock.calls.slice(2).map(([, init]) => String(init?.body));
    expect(modelRequests.every((body) => !body.includes(userId) && !body.includes(token) && !body.includes(custom.wish))).toBe(true);
    const firstModelRequest = JSON.parse(modelRequests[0] ?? "{}");
    const modelPreferences = JSON.parse(firstModelRequest.messages[1].content);
    expect(modelPreferences.preferences).toMatchObject({ budgetRange: custom.budgetRange, groupSize: custom.groupSize });
    expect(modelPreferences.preferences).not.toHaveProperty("wish");
    expect(modelPreferences.requiredStopIds).toEqual(["p-01"]);
    expect(console.info).toHaveBeenCalledWith(expect.not.stringContaining(custom.wish));
    const totalCap = modelRequests.reduce((sum, body) => {
      const match = /"max_tokens":(\d+)/.exec(body);
      return sum + Number(match?.[1]);
    }, 0);
    expect(totalCap).toBe(1200);
    expect(console.info).toHaveBeenCalledWith(expect.not.stringContaining(userId));
    expect(console.info).toHaveBeenCalledWith(expect.not.stringContaining(token));
  });

  it("rejects invalid custom preferences before reserving quota", async () => {
    const reply = await submit({
      ...input, budgetRange: { min: 350, max: 100 }, groupSize: 0, wish: "a".repeat(121),
    });
    expect(reply.status).toBe(400);
    await expect(reply.json()).resolves.toMatchObject({
      error: { fields: { budgetRange: expect.any(String), groupSize: expect.any(String), wish: expect.any(String) } },
    });
    expect(http).not.toHaveBeenCalled();
  });

  it("requests DeepSeek tool calls in the safety-compatible mode", async () => {
    const tools = await toolResponse('{"limit":8}').json();
    tools.choices[0].message.tool_calls.push({ id: "another", type: "function",
      function: { name: "get_tour_by_theme", arguments: '{"theme":"History","limit":8}' } });
    admit().mockResolvedValueOnce(Response.json(tools)).mockResolvedValueOnce(planResponse());
    await expect((await submit({ ...input, wish: "愿".repeat(120) })).json()).resolves.toMatchObject({ status: "ok" });
    const modelBodies = http.mock.calls.slice(2).map(([, init]) => String(init?.body));
    expect(modelBodies.every((body) => Buffer.byteLength(body) <= LLM_MAX_REQUEST_BYTES)).toBe(true);
    const modelCalls = modelBodies.map((body) => JSON.parse(body));
    expect(modelCalls).toMatchObject([
      { model: "deepseek-flash", tool_choice: "auto", safety_check: { level: "high" }, thinking: { type: "disabled" } },
      { model: "deepseek-flash", safety_check: { level: "high" }, thinking: { type: "disabled" } },
    ]);
    expect(modelCalls[1]).not.toHaveProperty("tools");
    expect(modelCalls[1]).not.toHaveProperty("tool_choice");
    expect(modelCalls[1]).not.toHaveProperty("response_format");
    expect(modelCalls[1].messages.map((message: { role: string }) => message.role)).toEqual(["system", "user"]);
    expect(JSON.parse(modelCalls[1].messages[1].content).catalogResults).toMatchObject([
      { tool: "search_pois" }, { tool: "get_tour_by_theme" },
    ]);
  });

  it("does not admit unauthenticated users or uninvited Auth accounts", async () => {
    await expect((await submit(input, "")).json()).resolves.toMatchObject({ fallbackReason: "auth_required" });
    expect(http).not.toHaveBeenCalled();
    http.mockResolvedValueOnce(new Response(null, { status: 401 }));
    await expect((await submit()).json()).resolves.toMatchObject({ fallbackReason: "auth_required" });
    expect(http).toHaveBeenCalledTimes(1);
    admit("auth_required", -1);
    await expect((await submit()).json()).resolves.toMatchObject({ fallbackReason: "auth_required" });
    expect(http).toHaveBeenCalledTimes(3);
  });

  it.each(["quota_exceeded", "global_quota_exceeded", "daily_budget_exceeded", "monthly_budget_exceeded"])(
    "returns %s without contacting the model", async (status) => {
    admit(status, 0);
    const reply = await submit();
    expect(reply.status).toBe(200);
    await expect(reply.json()).resolves.toMatchObject({
      status: "fallback", fallbackReason: status, plan: null, meta: { quotaRemaining: 0 },
    });
    expect(http).toHaveBeenCalledTimes(2);
  });

  it("fails closed when the quota store is unavailable", async () => {
    http.mockResolvedValueOnce(Response.json({ id: userId })).mockResolvedValueOnce(new Response(null, { status: 503 }));
    const reply = await submit();
    await expect(reply.json()).resolves.toMatchObject({ status: "fallback", fallbackReason: "quota_unavailable" });
    expect(http).toHaveBeenCalledTimes(2);
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining('"errorCode":"BETA_ADMISSION_UNAVAILABLE"'));
  });

  it.each([["什刹海", "p-05"], ["地坛", "p-13"]])(
    "keeps %s in the template when the model omits it", async (place, poiId) => {
      const wish = "想去" + place;
      admit()
        .mockResolvedValueOnce(toolResponse(JSON.stringify({ query: place })))
        .mockResolvedValueOnce(planResponse());
      const reply = await submit({ ...input, wish });
      await expect(reply.json()).resolves.toMatchObject({
        status: "fallback", fallbackReason: "invalid_output",
        meta: { toolCalls: [{ name: "search_pois", resultCount: 1 }] },
      });
      const plan = buildAiPlan({
        interests: ["History"], days: 1, pace: "balanced", budget: "medium", group: "solo",
      }, 0, wish);
      expect(plan.days[0]?.items[0]?.poiId).toBe(poiId);
    },
  );

  it("reports tool_error and does not ask for a final completion after bad tool arguments", async () => {
    admit().mockResolvedValueOnce(toolResponse('{"limit":9}'));
    const reply = await submit();
    await expect(reply.json()).resolves.toMatchObject({
      status: "fallback", fallbackReason: "tool_error",
      meta: { toolCalls: [{ name: "search_pois", status: "error", errorCode: "TOOL_BAD_ARGS" }] },
    });
    expect(http).toHaveBeenCalledTimes(3);
  });

  const campus: Destination = { id: "amap-BTEST0001", name: "中国传媒大学", address: "北京市朝阳区定福庄东街1号",
    kind: "education", lng: 116.550162, lat: 39.909106, amap: [116.556, 39.911] };
  const preferences: AiPlanInput = { interests: ["History"], days: 1, pace: "balanced", budget: "medium", group: "solo" };

  it("orders visits from the origin without mutating manual order, and schedules distinct activities", () => {
    const cafe: Destination = { ...campus, id: "p-03", kind: "dining", lng: 116.40 };
    const park: Destination = { ...campus, id: "p-04", kind: "park", lng: 116.41 };
    const manual = [campus, cafe, park];
    const ordered = orderByDistance(manual, { lng: 116.39, lat: campus.lat });
    expect(ordered.map(p => p.id)).toEqual([cafe.id, park.id, campus.id]);
    expect(manual[0]).toBe(campus);
    const items = planSelectedDestinations(preferences, 0, ordered, "zh").days[0]!.items;
    expect(new Set(items.map(i => i.durationMin)).size).toBe(3);
    expect(items.every(i => i.activity)).toBe(true);
  });

  it("schedules each selected stop once by default and keeps trailing days free", () => {
    expect(destinationDays([campus], 3).map(day => day.length)).toEqual([1,0,0]);
    expect(destinationDays([campus], 3, "split").map(day => day.length)).toEqual([1,1,1]);
    const plan = planSelectedDestinations({ ...preferences, days: 3 }, 0, [campus], "zh", "想拍建筑");
    expect(plan.days.map(day => day.items.length)).toEqual([1,0,0]);
    expect(plan.days[0]!.items[0]!.activity).toContain("拍照");
  });

  it("recomputes walking order and pace without another model call", () => {
    const cafe: Destination = { ...campus, id: "p-03", kind: "dining", lng: 116.40 };
    const park: Destination = { ...campus, id: "p-04", kind: "park", lng: 116.41 };
    const base = planSelectedDestinations(preferences, 0, [campus, cafe, park], "zh");
    const slower = adjustPlan(base, "slower", "zh");
    expect(slower.days[0]!.items.map(item => item.durationMin)).toEqual(
      base.days[0]!.items.map(item => Math.min(240, item.durationMin + 20)));
    const closer = adjustPlan(base, "less_walking", "zh");
    expect(closer.days[0]!.items.map(item => item.poiId)).toEqual([campus.id, park.id, cafe.id]);
  });

  it("passes the experience preference into destinations mode and allows free days", async () => {
    const stop = { poiId: "stop-1", name: "Anonymous stop", start: "09:00", durationMin: 120,
      activity: "Look at campus architecture from public areas.", transport: "walk" };
    admit().mockResolvedValueOnce(Response.json({ choices: [{ message: { content: JSON.stringify({
      days: [{ items: [stop] }, { items: [] }, { items: [] }], rationale: "One visit with free days." }) } }] }));
    const response = await (await submit({ ...input, days: 3, destinations: [campus], wish: "想拍建筑" })).json();
    expect(response.status).toBe("ok");
    expect(response.plan.days.map((day: { items: unknown[] }) => day.items.length)).toEqual([1,0,0]);
    const model = String(http.mock.calls[2]?.[1]?.body);
    expect(model).toContain("想拍建筑");
    for (const privateField of [campus.id, campus.name, campus.address, String(campus.lng)]) expect(model).not.toContain(privateField);
  });

  it("rewrites only activities while keeping the same selected stop and times", async () => {
    const previous = planSelectedDestinations(preferences, 0, [campus], "en");
    const stop = { poiId: "stop-1", name: "Anonymous stop", start: previous.days[0]!.items[0]!.start,
      durationMin: previous.days[0]!.items[0]!.durationMin, activity: "Try a new architecture photo angle.", transport: "walk" };
    admit().mockResolvedValueOnce(Response.json({ choices: [{ message: { content: JSON.stringify({
      days: [{ items: [stop] }], rationale: "Same stop, new activity." }) } }] }));
    const response = await (await submit({
      ...input, destinations: [campus], wish: "想拍建筑",
      adjust: { kind: "new_activities", previous: [{ items: [{ poiId: campus.id,
        start: previous.days[0]!.items[0]!.start, durationMin: previous.days[0]!.items[0]!.durationMin,
        transport: "walk", activity: "Old activity." }] }] },
    })).json();
    expect(response.status).toBe("ok");
    expect(response.plan.days[0].items[0]).toMatchObject({ poiId: campus.id,
      start: previous.days[0]!.items[0]!.start, durationMin: previous.days[0]!.items[0]!.durationMin,
      activity: stop.activity });
    const model = String(http.mock.calls[2]?.[1]?.body);
    expect(model).toContain("Rewrite only the activity");
    for (const privateField of [campus.id, campus.name, campus.address, String(campus.lng)]) expect(model).not.toContain(privateField);
  });

  it("keeps the selected non-catalog POI through the function, saved trip reader and map", async () => {
    const stop = { poiId: "stop-1", name: "Anonymous stop", start: "09:00", durationMin: 120, activity: "Look for visual storytelling in public campus spaces.", transport: "walk" };
    admit().mockResolvedValueOnce(Response.json({ choices: [{ message: { content: JSON.stringify({
      days: [{ items: [stop] }], rationale: "Morning visit." }) } }] }));
    const response = await (await submit({ ...input, locale: "zh", destinations: [campus] })).json();
    expect(response.status).toBe("ok");
    expect(http).toHaveBeenCalledTimes(3);
    const model = String(http.mock.calls[2]?.[1]?.body);
    expect(model).toContain("Simplified Chinese");
    expect(model).toContain("media arts");
    for (const privateField of [campus.id, campus.name, campus.address, String(campus.lng)]) expect(model).not.toContain(privateField);
    const days = (response.plan as AiPlan).days;
    expect(days[0]?.items).toEqual([{ ...stop, name: campus.name, poiId: campus.id, destination: campus }]);
    expect(tripFromState({ guideTrip: { days } })?.days).toEqual(days);
    expect(itineraryMapData(days, "zh").markers).toEqual([expect.objectContaining({
      title: campus.name, lng: campus.lng, lat: campus.lat, amap: campus.amap })]);
  });

  it("rejects a substituted Forbidden City route and preserves selected stops when AI is unavailable", async () => {
    admit().mockResolvedValueOnce(planResponse());
    const response = await (await submit({ ...input, destinations: [campus] })).json();
    expect(response.fallbackReason).toBe("invalid_output");
    http.mockResolvedValueOnce(Response.json(response));
    const local = await requestAiPlan(preferences, 0, new AbortController().signal, { destinations: [campus] }, token);
    expect(local).toMatchObject({ state: "fallback", plan: { days: [{ items: [{ poiId: campus.id, name: campus.name }] }] } });
    if (local.state === "fallback") expect(local.plan.days[0]?.items).toHaveLength(1);
  });

  it("rejects invalid selected places before reserving budget", async () => {
    const reply = await submit({ ...input, destinations: [{ ...campus, lng: 0 }] });
    expect(reply.status).toBe(400);
    expect(http).not.toHaveBeenCalled();
  });

  it("rejects invented POIs and never returns a partial route", async () => {
    admit().mockResolvedValueOnce(toolResponse())
      .mockResolvedValueOnce(planResponse("bad-poi"));
    const reply = await submit();
    await expect(reply.json()).resolves.toMatchObject({ status: "fallback", fallbackReason: "invalid_output", plan: null });
    expect(http).toHaveBeenCalledTimes(4);
  });

  it("ends the upstream request at the deadline and returns HTTP 200 fallback", async () => {
    vi.stubEnv("LLM_TIMEOUT_MS", "1");
    admit().mockImplementationOnce((_url, init) => new Promise((_resolve, reject) => {
      const signal = init?.signal;
      if (signal?.aborted) reject(signal.reason);
      else signal?.addEventListener("abort", () => reject(signal.reason), { once: true });
    }));
    const reply = await submit();
    expect(reply.status).toBe(200);
    await expect(reply.json()).resolves.toMatchObject({ status: "fallback", fallbackReason: "timeout", plan: null });
    expect(http).toHaveBeenCalledTimes(3);
  });

  it("records a second-round 400 without leaking the provider message or retrying", async () => {
    const providerMessage = "User content echoed by provider";
    admit().mockResolvedValueOnce(toolResponse())
      .mockResolvedValueOnce(Response.json({ error: { message: providerMessage } }, { status: 400 }));
    const result = await submit();
    const payload = await result.text();
    expect(payload).toContain('"fallbackReason":"llm_error"');
    expect(payload).not.toContain(providerMessage);
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining('"llmRound":"itinerary"'));
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining('"errorCode":"LLM_HTTP_400"'));
    expect(console.info).toHaveBeenCalledWith(expect.not.stringContaining(providerMessage));
    expect(http).toHaveBeenCalledTimes(4);
  });

  it("rejects an invalid DeepSeek key before looking up the visitor or reserving quota", async () => {
    vi.stubEnv("LLM_API_KEY", "DeepSeek 凭据占位文本");
    const result = await submit();
    await expect(result.json()).resolves.toMatchObject({ fallbackReason: "config_missing", meta: { quotaRemaining: -1 } });
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining('"errorCode":"CONFIG_LLM_KEY"'));
    expect(http).not.toHaveBeenCalled();
  });

  it("records an allowlisted connection error without including the transport message", async () => {
    const privateMessage = "transport details with a credential";
    admit().mockRejectedValueOnce(new TypeError(privateMessage, { cause: { code: "ENOTFOUND" } }));
    const result = await submit();
    await expect(result.json()).resolves.toMatchObject({ fallbackReason: "llm_error" });
    expect(console.info).toHaveBeenCalledWith(expect.stringContaining('"errorCode":"LLM_TRANSPORT_ENOTFOUND"'));
    expect(console.info).toHaveBeenCalledWith(expect.not.stringContaining(privateMessage));
  });
});
