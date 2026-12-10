import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { Link, useLocation } from "react-router";
import { LanguageSwitcher } from "@/components/LanguageSwitcher";
import { useLanguage } from "@/lib/language";
import "../styles/desktop-cover.css";

const places = [
  { left: 17, top: 46, zh: "什刹海", en: "Shichahai" },
  { left: 80, top: 49, zh: "景山公园", en: "Jingshan Park" },
  { left: 11, top: 74, zh: "颐和园", en: "Summer Palace" },
  { left: 87, top: 75, zh: "天坛", en: "Temple of Heaven" },
] as const;

export function DesktopCover({ member }: { member: boolean }) {
  const { locale, copy } = useLanguage();
  const { state } = useLocation();
  const zh = locale === "zh";
  const scene = useRef<HTMLElement>(null);
  const glass = useRef<HTMLButtonElement>(null);
  const [picked, setPicked] = useState(false);
  const [hit, setHit] = useState(-1);
  const start = useRef<{ x: number; y: number; alreadyPicked: boolean } | null>(null);

  function putBack() {
    setPicked(false);
    setHit(-1);
    glass.current?.style.removeProperty("--glass-x");
    glass.current?.style.removeProperty("--glass-y");
  }
  function move(x: number, y: number) {
    const frame = scene.current;
    const button = glass.current;
    if (!frame || !button) return;
    const px = Math.max(0, Math.min(frame.clientWidth, x));
    const py = Math.max(0, Math.min(frame.clientHeight, y));
    button.style.setProperty("--glass-x", px + "px");
    button.style.setProperty("--glass-y", py + "px");
    setHit(places.findIndex(place => Math.hypot(px - place.left * frame.clientWidth / 100,
      py - place.top * frame.clientHeight / 100) <= button.offsetWidth * .54));
  }
  function track(e: PointerEvent<HTMLElement>) {
    if (!picked || !scene.current || (e.target as HTMLElement).closest(".cover-tools, .cover-foot")) return;
    const box = scene.current.getBoundingClientRect();
    move(e.clientX - box.left, e.clientY - box.top);
  }
  return (
    <section ref={scene} className={"city-poster" + (member ? " city-poster-member" : "")}
      aria-labelledby="poster-name" onPointerMove={track}
      onKeyDown={e => { if (picked && e.key === "Escape") { putBack(); glass.current?.focus(); } }}>
      <nav className="cover-tools" aria-label={copy.mainNavigation}>
        {!member && <LanguageSwitcher compact />}
        <Link to={member ? "/tours" : "/login"} state={state}>
          {member ? copy.tours : zh ? "登录" : "Sign in"}
        </Link>
        <Link className="cover-enter" to={member ? "/ai-plan" : "/login?register=1"} state={state}>
          {member ? (zh ? "规划行程" : "Plan a trip") : zh ? "注册" : "Register"}
        </Link>
      </nav>
      <h1 id="poster-name" lang="en">Beijing-go</h1>
      <img className="poster-ip" alt={zh ? "北京探险家" : "Beijing explorer"} src="/images/explorer-cover.png" fetchPriority="high" />
      <button type="button" ref={glass} className="poster-lens" data-found={hit !== -1}
        aria-label={zh ? "拿起或放回放大镜" : "Pick up or return the magnifier"} aria-pressed={picked}
        onPointerDown={e => {
          if (e.button !== 0) return;
          start.current = { x: e.clientX, y: e.clientY, alreadyPicked: picked };
          e.currentTarget.setPointerCapture(e.pointerId);
          setPicked(true);
        }}
        onPointerUp={e => { const first = start.current; start.current = null;
          if (first?.alreadyPicked && Math.hypot(e.clientX-first.x, e.clientY-first.y)<5) putBack(); }}
        onPointerCancel={putBack}
        onClick={e => { if (e.detail === 0) { if (picked) putBack(); else setPicked(true); } }}>
        <span className="poster-glass" aria-live="polite">{places[hit]?.[zh ? "zh" : "en"]}</span>
      </button>
      {picked && places.map((p,i) => <button key={p.en} type="button" className="poster-glint"
        style={{left:p.left+"%",top:p.top+"%"} as CSSProperties}
        aria-label={zh ? "探索光点 "+(i+1) : "Explore point "+(i+1)}
        onClick={() => { if (scene.current) move(scene.current.clientWidth*p.left/100,scene.current.clientHeight*p.top/100); }} />)}
      <footer className="cover-foot">
        {picked ? <button type="button" onClick={() => { putBack(); glass.current?.focus(); }}>{zh ? "放回手中" : "Return magnifier"}</button>
          : <span>{zh ? "拿起放大镜，找找北京的景点。" : "Pick up the magnifier to find places in Beijing."}</span>}
        {!member && <Link to="/privacy">{zh ? "隐私说明" : "Privacy"}</Link>}
      </footer>
    </section>
  );
}

