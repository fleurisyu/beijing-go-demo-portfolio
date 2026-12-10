import { useEffect, useState } from "react";
import { useBetaAuth } from "@/lib/betaAuth";
import { useLanguage } from "@/lib/language";

async function compress(file: File) {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.type) || file.size > 8 * 1024 ** 2)
    throw Error();
  const bitmap = await createImageBitmap(file);
  try {
    const ratio = Math.min(1, 1280 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const ctx = canvas.getContext("2d");
    if (!ctx) throw Error();
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    for (const quality of [0.8, 0.6, 0.4]) {
      const image = canvas.toDataURL("image/webp", quality);
      if (image.startsWith("data:image/webp;") && image.length <= 660000) return image;
    }
    throw Error();
  } finally {
    bitmap.close();
  }
}

export function RoutePhotos({ planId }: { planId: string }) {
  const client = useBetaAuth()?.client;
  const zh = useLanguage().locale === "zh";
  const [rows, setRows] = useState<{ slot: number; image: string }[]>([]);
  const [refresh, reload] = useState(0);
  const [state, setState] = useState<"loading" | "ready" | "busy" | "loadError" | "error">(
    "loading",
  );
  useEffect(() => {
    if (!client) return;
    const ac = new AbortController();
    setState("loading");
    void client
      .from("route_photos")
      .select("slot,image")
      .eq("plan_id", planId)
      .order("slot")
      .abortSignal(ac.signal)
      .then(({ data, error }) => {
        if (!ac.signal.aborted) {
          setRows(data ?? []);
          setState(error ? "loadError" : "ready");
        }
      });
    return () => ac.abort();
  }, [client, planId, refresh]);
  async function change(slot: number, file?: File) {
    if (!client || state === "busy") return;
    setState("busy");
    try {
      const result = file
        ? await client
            .from("route_photos")
            .insert({ plan_id: planId, slot, image: await compress(file) })
        : await client.from("route_photos").delete().eq("plan_id", planId).eq("slot", slot);
      if (result.error) throw result.error;
      reload((n) => n + 1);
    } catch {
      setState("error");
    }
  }
  const slot = [1, 2, 3].find((n) => !rows.some((r) => r.slot === n));
  return (
    <section className="route-journal">
      <h2>{zh ? "路线相册" : "Route album"}</h2>
      <p>{zh ? "仅自己可见 · 最多 3 张，单张 8 MB 以内" : "Private · Up to 3 photos, 8 MB each"}</p>
      {state === "loadError" ? (
        <button className="action action-secondary" onClick={() => reload((n) => n + 1)}>
          {zh ? "加载失败，重试" : "Could not load. Retry"}
        </button>
      ) : (
        <>
          <div className="journal-photos">
            {rows.map((r) => (
              <figure key={r.slot}>
                <img src={r.image} alt={(zh ? "路线照片 " : "Route photo ") + r.slot} />
                <button
                  type="button"
                  className="text-action"
                  disabled={state === "busy"}
                  onClick={() => {
                    if (window.confirm(zh ? "删除这张路线照片？" : "Delete this photo?"))
                      void change(r.slot);
                  }}
                >
                  {zh ? "删除" : "Delete"}
                </button>
              </figure>
            ))}
          </div>
          {slot && (
            <label className="booking-field">
              {zh ? "添加照片" : "Add photo"}
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={state === "loading" || state === "busy"}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  e.target.value = "";
                  if (file) void change(slot, file);
                }}
              />
            </label>
          )}
        </>
      )}
      {state === "error" && (
        <p role="alert">
          {zh
            ? "操作失败，请检查网络或选择 JPG、PNG、WebP 图片后重试。"
            : "Could not save. Check connection or use a JPG, PNG or WebP image."}
        </p>
      )}
      {state === "busy" && <p role="status">{zh ? "正在保存…" : "Saving…"}</p>}
    </section>
  );
}
