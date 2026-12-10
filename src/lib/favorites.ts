import { useSyncExternalStore } from "react";
import { favoritesKey, demoReset, withBrowserLock } from "./storage";

type Kind = "tours" | "guides";
type Favorites = Record<Kind, string[]>;
const empty: Favorites = { tours: [], guides: [] };
const eventName = "beijing-go-favorites-changed";
let cachedKey: string | null | undefined;
let cached = empty;

function parse(raw: string | null): Favorites {
  try {
    const data: unknown = raw ? JSON.parse(raw) : null;
    if (!data || typeof data !== "object") return empty;
    const values = data as Partial<Favorites>;
    const ids = (kind: Kind) => {
      const items = values[kind];
      return Array.isArray(items) ? items.filter((entry) => typeof entry === "string") : [];
    };
    return { tours: ids("tours"), guides: ids("guides") };
  } catch {
    return empty;
  }
}

function snapshot() {
  try {
    const raw = localStorage.getItem(favoritesKey);
    if (raw !== cachedKey) {
      cachedKey = raw;
      cached = parse(raw);
    }
    return cached;
  } catch {
    return empty;
  }
}

function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === favoritesKey || event.key === null) listener();
  };
  window.addEventListener(eventName, listener);
  window.addEventListener(demoReset, listener);
  window.addEventListener("storage", onStorage);
  return () => {
    window.removeEventListener(eventName, listener);
    window.removeEventListener(demoReset, listener);
    window.removeEventListener("storage", onStorage);
  };
}

export function useFavorites() {
  return useSyncExternalStore(subscribe, snapshot);
}

export async function toggleFavorite(kind: Kind, id: string): Promise<boolean | null> {
  try {
    return await withBrowserLock("beijing-go-favorites", () => {
      const current = parse(localStorage.getItem(favoritesKey));
      const selected = !current[kind].includes(id);
      const ids = selected ? [...current[kind], id] : current[kind].filter((item) => item !== id);
      localStorage.setItem(favoritesKey, JSON.stringify({ ...current, [kind]: ids }));
      window.dispatchEvent(new Event(eventName));
      return selected;
    });
  } catch {
    return null;
  }
}
