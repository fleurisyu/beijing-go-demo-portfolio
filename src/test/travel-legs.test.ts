// @vitest-environment node
import { afterEach, expect, it, vi } from "vitest";
import route from "../../netlify/functions/travel-legs";
import { itineraryMapData } from "../lib/map/itinerary";
import type { Destination } from "../types";

const beta = "https://beta.example.invalid";
const preview = "https://preview.example.invalid";
const point = (lng: number) => ({ lng, lat: 39.9, native: true });
const request = (origin: string, points: unknown[]) => new Request(beta + "/api/travel-legs", {
  method:"POST", headers:{origin,"content-type":"application/json"}, body:JSON.stringify({mode:"driving",points}),
});
afterEach(() => { vi.unstubAllGlobals(); vi.unstubAllEnvs(); });
it("uses provider distances in order and keeps a failed leg unavailable",async () => {
  vi.stubEnv("AMAP_JS_KEY","fixture_public_map_key");
  vi.stubEnv("AMAP_SECURITY_JS_CODE","fixture_private_map_code");
  const http = vi.fn().mockResolvedValueOnce(Response.json({status:"1",route:{paths:[{distance:"2570",duration:"612"}]}}))
    .mockResolvedValueOnce(Response.json({status:"0"}));
  vi.stubGlobal("fetch",http);
  const res = await route(request(preview,[point(116.4),point(116.41),point(116.42)]));
  expect(await res.json()).toEqual({legs:[{meters:2570,seconds:612},null]});
  expect(res.headers.get("access-control-allow-origin")).toBe(preview);
  expect(http.mock.calls[0]?.[0].pathname).toBe("/v3/direction/driving");
});
it("refuses unrelated origins and invalid coordinates before routing",async () => {
  expect((await route(request("https://unrelated.example",[point(116),point(117)]))).status).toBe(403);
  expect((await route(request(beta,[point(150),point(117)]))).status).toBe(400);
});
it("pins the shared starting point on every day that has stops",() => {
  const origin: Destination = { id:"p-01", name:"Hotel", kind:"place", address:"", lng:116.4, lat:39.9 };
  const stop = (id: string, name: string, lng: number) => ({ poiId:id, name, start:"09:00", durationMin:60, transport:"walk",
    destination:{ id, name, kind:"place" as const, address:"", lng, lat:39.9 } });
  const data = itineraryMapData([
    { label:"1", items:[stop("a","A",116.41)] },
    { label:"2", items:[] },
    { label:"3", items:[stop("b","B",116.42)] },
  ], "en", origin);
  expect(data.markers.filter((p) => p.order === 0).map((p) => p.day)).toEqual([0]);
  expect(data.routes.map((r) => r.day)).toEqual([1,3]);
  expect(data.routes[0]?.coordinates[0]).toEqual([origin.lng,origin.lat]);
});
