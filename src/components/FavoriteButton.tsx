import { useEffect, useRef, useState } from "react";
import { toggleFavorite, useFavorites } from "@/lib/favorites";
import { useLanguage } from "@/lib/language";

export function FavoriteButton({ kind, id }: { kind: "tours" | "guides"; id: string }) {
  const { copy } = useLanguage();
  const selected = useFavorites()[kind].includes(id);
  const running = useRef(false);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<"favoriteAdded" | "favoriteRemoved" | "storageFailed" | null>(null);

  useEffect(() => {
    if (!notice || notice === "storageFailed") return;
    const timeout = window.setTimeout(() => setNotice(null), 2500);
    return () => window.clearTimeout(timeout);
  }, [notice]);

  async function toggle() {
    if (running.current) return;
    running.current = true;
    setBusy(true);
    const changed = await toggleFavorite(kind, id);
    setNotice(changed === null ? "storageFailed" : changed ? "favoriteAdded" : "favoriteRemoved");
    running.current = false;
    setBusy(false);
  }

  return (
    <div className="space-y-2">
      <button type="button" className="action action-secondary" disabled={busy}
        aria-pressed={selected} onClick={() => void toggle()}>
        {busy ? copy.savingChange : selected ? copy.unfavorite : copy.favorite}
      </button>
      {notice && <p className="text-sm" role={notice === "storageFailed" ? "alert" : "status"}>{copy[notice]}</p>}
    </div>
  );
}
