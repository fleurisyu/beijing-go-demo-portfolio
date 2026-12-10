// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import search from "../../netlify/functions/destination-search";

afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });

it("searches Beijing by name and retains the native coordinates for a non-catalog result", async () => {
  vi.stubEnv("AMAP_JS_KEY", "fixture_public_map_key");
  vi.stubEnv("AMAP_SECURITY_JS_CODE", "fixture_private_map_code");
  const raw = { id: "BX12345678", adcode: "110105", adname: "朝阳区", name: "测试书店",
    location: "116.56,39.92", address: "定福庄", type: "购物服务" };
  const http = vi.fn<typeof fetch>().mockResolvedValueOnce(Response.json({ status: "1", pois: [raw,
    { ...raw, id: "BX99999999", adcode: "130100" }] }))
    .mockResolvedValueOnce(new Response('jsonp_0_0_({"status":"1","locations":"116.566,39.921"});'));
  vi.stubGlobal("fetch", http);
  const reply = await search(new Request("https://beta.example/api/destination-search", { method: "POST",
    headers: { origin: "https://beta.example", "content-type": "application/json" }, body: JSON.stringify({ query: raw.name }) }));
  expect(reply.status).toBe(200);
  expect(await reply.json()).toEqual({ places: [{ id: "amap-BX12345678", name: raw.name, address: "朝阳区 · 定福庄",
    kind: "place", lng: 116.554, lat: 39.919, amap: [116.56, 39.92] }] });
  expect(new URL(String(http.mock.calls[0]?.[0])).searchParams.get("keywords")).toBe(raw.name);
});
