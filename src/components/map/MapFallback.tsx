import { MapPlaceholder } from "@/components/ui-kit";
import { phase2 } from "@/content/phase2";
import { useLanguage } from "@/lib/language";
import type { MapFallbackReason } from "@/lib/map/types";

export function MapFallback({
  reason, pointCount, retry,
}: { reason: MapFallbackReason; pointCount: number; retry: () => void }) {
  const { locale } = useLanguage();
  const copy = phase2[locale];
  const message = reason === "no_coordinates" ? copy.mapNoCoordinates
    : reason === "webgl_unsupported" ? copy.mapWebgl
    : reason === "no_token" || reason === "config_disabled" ? copy.mapNoConfig
    : copy.mapLoadFailed;

  return (
    <div className="space-y-2">
      <p role="status">{message}</p>
      <MapPlaceholder pointCount={pointCount} />
      {reason !== "no_coordinates" && reason !== "config_disabled" && (
        <button type="button" className="action action-secondary" onClick={retry}>{copy.mapRetry}</button>
      )}
    </div>
  );
}
