import { useEffect, useRef, useState } from "react";
import { useLanguage } from "@/lib/language";

type Orientation = typeof DeviceOrientationEvent & { requestPermission?: () => Promise<string> };

export function ExplorerScene() {
  const frame = useRef<HTMLDivElement>(null),
    gesture = useRef(0);
  const [tilt, setTilt] = useState(false),
    [hint, setHint] = useState(false),
    [reduce, setReduce] = useState(false);
  const zh = useLanguage().locale === "zh";
  function move(x: number, y: number) {
    cancelAnimationFrame(gesture.current);
    gesture.current = requestAnimationFrame(() => {
      frame.current?.style.setProperty("--yaw", Math.max(-1, Math.min(1, x)) * 7 + "deg");
      frame.current?.style.setProperty("--pitch", Math.max(-1, Math.min(1, y)) * -5 + "deg");
    });
  }
  useEffect(() => {
    const mq = matchMedia("(prefers-reduced-motion: reduce)");
    const sync = () => {
      setReduce(mq.matches);
      if (mq.matches) {
        setTilt(false);
        move(0, 0);
      }
    };
    sync();
    mq.addEventListener("change", sync);
    return () => {
      mq.removeEventListener("change", sync);
      cancelAnimationFrame(gesture.current);
    };
  }, []);
  useEffect(() => {
    if (!tilt) return;
    let base: number | undefined;
    let received = false;
    const timer = setTimeout(() => {
      if (!received) {
        setTilt(false);
        setHint(true);
      }
    }, 2000);
    const orient = (e: DeviceOrientationEvent) => {
      if (e.gamma === null || e.beta === null) return;
      received = true;
      base ??= e.beta;
      move(e.gamma / 24, (e.beta - base) / 18);
    };
    window.addEventListener("deviceorientation", orient);
    return () => {
      clearTimeout(timer);
      window.removeEventListener("deviceorientation", orient);
      move(0, 0);
    };
  }, [tilt]);
  async function toggle() {
    if (tilt) {
      setTilt(false);
      return;
    }
    try {
      const sensor = window.DeviceOrientationEvent as Orientation | undefined;
      if (
        !sensor ||
        (sensor.requestPermission && (await sensor.requestPermission()) !== "granted")
      ) {
        setHint(true);
        return;
      }
      setHint(false);
      setTilt(true);
    } catch {
      setHint(true);
    }
  }
  return (
    <div
      className="explorer-exhibit"
      ref={frame}
      onPointerMove={(e) => {
        if (reduce || e.pointerType !== "mouse" || tilt) return;
        const r = e.currentTarget.getBoundingClientRect();
        move((2 * (e.clientX - r.left)) / r.width - 1, (2 * (e.clientY - r.top)) / r.height - 1);
      }}
      onPointerLeave={() => {
        if (!tilt && !reduce) move(0, 0);
      }}
    >
      <div className="exhibit-space">
        <div className="exhibit-sculpture">
          <span className="exhibit-orbit" aria-hidden="true" />
          <figure>
            <img
              src="/images/explorer-clean.jpg"
              alt={
                zh
                  ? "戴地图兜帽、用放大镜探路的北京探险家"
                  : "The Beijing explorer in a map hood with a magnifying glass"
              }
              fetchPriority="high"
            />
          </figure>
          <span className="exhibit-pebble" aria-hidden="true" />
        </div>
      </div>
      {!reduce && (
        <button
          type="button"
          className="motion-switch"
          aria-pressed={tilt}
          onClick={() => void toggle()}
        >
          {zh ? (tilt ? "关闭倾斜视角" : "开启倾斜视角") : tilt ? "Disable tilt" : "Enable tilt"}
        </button>
      )}
      {hint && (
        <p role="status" className="motion-hint">
          {zh ? "此设备暂不能使用倾斜视角。" : "Tilt is unavailable on this device."}
        </p>
      )}
    </div>
  );
}
