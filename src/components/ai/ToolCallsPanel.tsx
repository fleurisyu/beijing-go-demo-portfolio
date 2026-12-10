import { phase2 } from "@/content/phase2";
import { useLanguage } from "@/lib/language";
import type { AiPlanMeta } from "@/types/phase2";

export function ToolCallsPanel({ meta, requestId }: { meta?: AiPlanMeta | undefined; requestId?: string | undefined }) {
  const { locale } = useLanguage();
  const copy = phase2[locale];
  const id = meta?.requestId ?? requestId;
  if (!meta && !id) return null;

  return (
    <details>
      <summary className="card-title min-h-11 cursor-pointer content-center">{copy.toolCalls}</summary>
      <div className="space-y-2">
        {meta?.toolCalls.length ? (
          <ul className="space-y-2">
            {meta.toolCalls.map((tool) => (
              <li key={tool.id}>
                {tool.name === "search_pois" ? copy.poiSearch : copy.tourSearch}
                {" · "}
                {tool.status === "ok"
                  ? [copy.toolOk, tool.resultCount].filter((item) => item !== undefined).join(" ")
                  : copy.toolError}
                {" · "}{tool.latencyMs} ms{tool.errorCode && <> · <code>{tool.errorCode}</code></>}
              </li>
            ))}
          </ul>
        ) : <p>{copy.noTools}</p>}
        {meta && meta.quotaRemaining >= 0 && <p>{copy.quotaRemaining} {meta.quotaRemaining}</p>}
        {id && <p className="break-all">{copy.requestId} <code>{id}</code></p>}
      </div>
    </details>
  );
}
