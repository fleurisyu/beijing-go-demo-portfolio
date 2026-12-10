import { act } from "react";
import { createRoot } from "react-dom/client";
import { MemoryRouter } from "react-router";
import { expect, it, vi } from "vitest";
import { AiPlan } from "../pages/AiPlan";
import { LanguageProvider } from "../lib/language";

vi.mock("@/lib/betaConfig", () => ({ betaEnabled: true }));

it("requires confirmation and schedules the chosen campus rather than the similarly named station", async () => {
  const available = [
    { id: "amap-BSAMPLE01", name: "传媒大学（地铁站）", kind: "place" },
    { id: "amap-BSAMPLE02", name: "中国传媒大学", kind: "education" },
  ].map(p => ({ ...p, address: "朝阳区", lat: 39.911, lng: 116.551 }));
  const http = vi.fn(async () => Response.json({ places: available }));
  vi.stubGlobal("fetch", http);
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  try {
    await act(async () => root.render(<MemoryRouter><LanguageProvider><AiPlan /></LanguageProvider></MemoryRouter>));
    const input = host.querySelector<HTMLInputElement>('input[placeholder*="中国传媒大学"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "中国传媒大学");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    const submit = () => host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }));
    await act(async () => { submit(); });
    expect(host.querySelector('[role="alert"]')).toHaveTextContent(/select a search result/i);
    expect(http).not.toHaveBeenCalled();
    const button = (text: string) => [...host.querySelectorAll("button")].find(b => b.textContent?.includes(text))!;
    await act(async () => { input.closest("fieldset")!.querySelector("button")!.click(); });
    await act(async () => { button("中国传媒大学").click(); });
    expect(host.querySelector(".place-results")).toBeNull();
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(input, "传媒大学");
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    await act(async () => { input.closest("fieldset")!.querySelector("button")!.click(); });
    await act(async () => { button("传媒大学（地铁站）").click(); });
    const selected = input.closest("fieldset")!.querySelector("ol")!;
    expect(selected.children).toHaveLength(2);
    await act(async () => { selected.querySelector<HTMLButtonElement>('button[aria-label^="Move up"]:enabled')!.click(); });
    expect(selected.firstElementChild).toHaveTextContent("地铁站");
    await act(async () => { selected.firstElementChild!.querySelector<HTMLButtonElement>("button.text-action")!.click(); });
    await act(async () => { submit(); });
    const itinerary = host.querySelector(".itinerary-list")!;
    expect(itinerary.querySelectorAll("li")).toHaveLength(1);
    expect(itinerary).toHaveTextContent("中国传媒大学");
    expect(itinerary).not.toHaveTextContent(/故宫|Forbidden City|地铁站/);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
