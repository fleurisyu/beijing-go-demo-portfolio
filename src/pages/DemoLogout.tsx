import { Link, Navigate, useNavigate } from "react-router";
import { useDemoSession } from "@/lib/demoSession";
import { useLanguage } from "@/lib/language";
import { Placeholder } from "./Placeholder";

export function DemoLogout() {
  const { copy } = useLanguage();
  const { active, end } = useDemoSession();
  const navigate = useNavigate();

  if (!active) return <Navigate to="/login" replace />;

  function confirm() {
    end();
    void navigate("/login", { replace: true, state: { loggedOut: true } });
  }

  return (
    <Placeholder title={copy.signOutConfirm} note={copy.signOutHint}>
      <section className="booking-actions">
        <Link className="action action-secondary" to="/me">{copy.userCenter}</Link>
        <button className="action" type="button" onClick={confirm}>{copy.entrySignOut}</button>
      </section>
    </Placeholder>
  );
}
