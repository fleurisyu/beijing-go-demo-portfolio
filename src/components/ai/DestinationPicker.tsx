import { useEffect, useRef, useState } from "react";
import { Modal } from "@/components/ui-kit";
import type { Destination } from "@/types";
import { itineraryPlaces, itineraryPlaceNames } from "@/lib/ai/catalog";
import { readDestination } from "@/lib/ai/destinations";
import { useLanguage } from "@/lib/language";
import { phase2 } from "@/content/phase2";

export function DestinationPicker({ value, query, onQuery, onChange, limit, origin = false, label }: {
  value: Destination[]; query: string; onQuery: (text: string) => void;
  onChange: (places: Destination[]) => void; limit: number; origin?: boolean; label?: string;
}) {
  const { locale } = useLanguage();
  const zh = locale === "zh";
  const [mobile, setMobile] = useState(() => window.matchMedia?.("(max-width: 43.99rem)").matches ?? false);
  const [open, setOpen] = useState(false);
  const list = useRef<HTMLUListElement>(null);
  const input = useRef<HTMLInputElement>(null);
  useEffect(() => {
    const media = window.matchMedia?.("(max-width: 43.99rem)");
    if (!media) return;
    const resize = () => { setMobile(media.matches); setOpen(false); };
    media.addEventListener("change", resize);
    return () => media.removeEventListener("change", resize);
  }, []);
  const labels = phase2[locale];
  const [results, setResults] = useState<Destination[]>([]);
  const [state, setState] = useState<"idle" | "loading" | "found" | "empty" | "offline">("idle");
  const active = useRef<AbortController | null>(null);
  useEffect(() => () => active.current?.abort(), []);

  function edit(text: string) {
    active.current?.abort();
    onQuery(text);
    setResults([]);
    setState("idle");
  }

  async function search() {
    const term = query.trim();
    if (!term) return;
    active.current?.abort();
    const controller = new AbortController();
    active.current = controller;
    setState("loading");
    setResults([]);
    try {
      const response = await fetch("/api/destination-search", { method: "POST", credentials: "omit",
        headers: { "content-type": "application/json" }, body: JSON.stringify({ query: term, ...(origin ? { address: true } : {}) }),
        signal: AbortSignal.any([controller.signal, AbortSignal.timeout(11_000)]) });
      if (!response.ok) throw new Error("SEARCH");
      const data = await response.json();
      if (!Array.isArray(data?.places)) throw new Error("SEARCH");
      const places = (data.places as unknown[]).map(readDestination).filter(place => place !== undefined);
      if (controller.signal.aborted) return;
      setResults(places);
      setState(places.length ? "found" : "empty");
    } catch {
      if (controller.signal.aborted) return;
      setState("offline");
    }
  }

  const localMatches: Destination[] = state === "empty" || state === "offline"
    ? itineraryPlaces.filter(p => itineraryPlaceNames(p).some(name => name.toLowerCase().includes(query.trim().toLowerCase())))
      .slice(0, 6).map(p => ({ id: p.poi_id, name: locale === "zh" ? p.name_cn : p.name_en,
        address: p.location.region, kind: p.poi_id === "p-14" ? "education" : "place",
        lng: p.location.lng, lat: p.location.lat }))
    : [];
  const choices = results.length ? results : localMatches;
  const title = label ?? (origin ? labels.origin : labels.destinations);
  const addLabel = origin ? (zh ? "设置出发地" : "Set starting point") : (zh ? "添加目的地" : "Add destination");
  function close() { edit(""); setOpen(false); }
  function move(index: number, by: number) {
    const places = [...value];
    const place = places.splice(index, 1)[0];
    if (place) { places.splice(index + by, 0, place); onChange(places); }
  }
  const searchFields = <div className="place-search space-y-2">
    <label className="booking-field">{origin ? labels.originAddress : labels.placeName}
      <input ref={input} value={query} maxLength={80} placeholder={origin ? labels.originExample : labels.placeExample}
        onChange={e => edit(e.target.value)} onKeyDown={e => {
          if (e.key === "ArrowDown" && choices.length) {
            e.preventDefault(); list.current?.querySelector<HTMLButtonElement>("button:enabled")?.focus();
          }
          if (e.key === "Enter" && !e.nativeEvent.isComposing) { e.preventDefault(); void search(); }
        }} />
    </label>
    <button type="button" className="action action-secondary" disabled={!query.trim() || state === "loading"}
      onClick={() => void search()}>{labels.searchMap}</button>
    <p role="status">{state === "loading" ? labels.placeSearching : state === "offline" ? labels.placeOffline
      : state === "empty" ? labels.placeEmpty : state === "found" ? labels.chooseResult : ""}</p>
    {localMatches.length > 0 && <p>{labels.localMatches}</p>}
    {choices.length > 0 && <ul className="place-results" ref={list} onKeyDown={e => {
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const buttons = Array.from(e.currentTarget.querySelectorAll<HTMLButtonElement>("button:enabled"));
      const at = buttons.indexOf(e.target as HTMLButtonElement);
      if (at < 0) return;
      e.preventDefault();
      buttons[(at + (e.key === "ArrowDown" ? 1 : -1) + buttons.length) % buttons.length]?.focus();
    }}>{choices.map(place =>
      <li key={place.id}><button type="button"
        disabled={value.some(p => p.id === place.id) || (!origin && value.length >= limit)}
        onClick={() => {
          onChange(origin ? [place] : [...value, place]);
          close();
          if (!mobile) input.current?.focus();
        }}>
        <strong>{place.name}</strong>{place.address && <span>{place.address}</span>}
      </button></li>)}</ul>}
  </div>;
  return <fieldset className="place-picker space-y-2">
    <legend>{title}</legend>
    {mobile ? <>
      <button type="button" className="action action-secondary" aria-haspopup="dialog"
        disabled={!origin && value.length >= limit} onClick={() => setOpen(true)}>{addLabel}</button>
      <Modal variant="drawer" open={open} title={addLabel} onClose={close} closeLabel={zh ? "关闭" : "Close"}>
        {searchFields}
      </Modal>
    </> : searchFields}
    {value.length > 0 && <div><strong>{origin ? labels.selectedOrigin : labels.selectedDestinations + " (" + value.length + "/" + limit + ")"}</strong>
      <ol className="place-selection">{value.map((place,index) => <li key={place.id}>
        <strong>{!origin && (index + 1) + ". "}{place.name}</strong>
        <div className="place-actions">
          {!origin && value.length > 1 && ([-1, 1] as const).map(by => {
            const label = by < 0 ? (zh ? "上移" : "Move up") : (zh ? "下移" : "Move down");
            return <button type="button" key={by} aria-label={label + " " + place.name}
              disabled={index + by < 0 || index + by >= value.length} onClick={() => move(index, by)}>{by < 0 ? "↑" : "↓"}</button>;
          })}
          <button type="button" className="text-action" aria-label={labels.removePlace + " " + place.name}
            onClick={() => onChange(value.filter(p => p.id !== place.id))}>{labels.removePlace}</button>
        </div>
      </li>)}</ol></div>}
    {!origin && value.length >= limit && <p className="planner-note">{labels.stopLimit}</p>}
  </fieldset>;
}
