import { useRef, useState } from "react";
import { useBetaAuth } from "./betaAuth";

type Submission =
  | { table: "saved_plans"; values: { plan_json: object } }
  | { table: "guide_requests"; values: { guide_id: string | null; trip_json: object; contact: string } }
  | { table: "feedback"; values: { message: string } };

export function useBetaSubmission() {
  const auth = useBetaAuth();
  const attempt = useRef<{ payload: string; id: string } | null>(null);
  const inFlight = useRef(false);
  const [status, setStatus] = useState<"idle" | "pending" | "saved" | "error">("idle");

  async function submit({ table, values }: Submission) {
    const client = auth?.client;
    const userId = auth?.session?.user.id;
    if (!client || !userId || inFlight.current || status === "saved") return;
    inFlight.current = true;
    setStatus("pending");

    try {
      const payload = JSON.stringify([table, userId, values]);
      const id = attempt.current?.payload === payload ? attempt.current.id : crypto.randomUUID();
      attempt.current = { id, payload };
      const { error } = await client.from(table).insert({ ...values, id, user_id: userId });
      if (!error) {
        setStatus("saved");
        return;
      }
      if (error.code === "23505") {
        const existing = await client.from(table).select("id").eq("user_id", userId).eq("id", id).maybeSingle();
        if (!existing.error && existing.data?.id === id) {
          setStatus("saved");
          return;
        }
      }
      setStatus("error");
    } catch {
      setStatus("error");
    } finally {
      inFlight.current = false;
    }
  }

  return { status, submit };
}
