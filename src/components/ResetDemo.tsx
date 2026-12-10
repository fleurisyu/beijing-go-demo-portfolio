import { useState } from "react";
import { Modal } from "@/components/ui-kit";
import { useLanguage } from "@/lib/language";
import { resetDemoData } from "@/lib/storage";

export function ResetDemo() {
  const { copy } = useLanguage();
  const [open, setOpen] = useState(false);
  const [feedback, setFeedback] = useState<"success" | "error" | null>(null);

  function reset() {
    if (!resetDemoData()) {
      setFeedback("error");
      return;
    }
    setFeedback("success");
    setOpen(false);
  }

  return (
    <section className="reset-panel">
      <button type="button" className="action action-secondary" onClick={() => {
        setFeedback(null);
        setOpen(true);
      }}>
        {copy.reset}
      </button>
      {feedback === "success" && <p role="status">{copy.resetOk}</p>}
      <Modal open={open} onClose={() => setOpen(false)} title={copy.resetTitle} closeLabel={copy.cancel}
        actions={<button type="button" className="action" onClick={reset}>{copy.reset}</button>}>
        <p>{copy.resetBody}</p>
        {feedback === "error" && <p role="alert">{copy.resetFail}</p>}
      </Modal>
    </section>
  );
}
