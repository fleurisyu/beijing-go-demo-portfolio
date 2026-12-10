import { isPlaceholderAction, placeholder } from "../../src/lib/placeholder";
import { apiError, isRecord, json, methodError, readJson } from "./_lib/schema";

export const config = { path: "/api/placeholder" };
const contractMessage = "This feature is a demo placeholder. No real request was sent.";

export default async function handler(request: Request): Promise<Response> {
  const requestId = "req_" + crypto.randomUUID();
  if (request.method !== "POST") return methodError(requestId, "POST");
  const parsed = await readJson(request, requestId);
  if (!parsed.ok) return parsed.response;
  const data = parsed.data;
  if (!isRecord(data) || !isPlaceholderAction(data["action"])) {
    return apiError(requestId, 400, "BAD_REQUEST", "Choose a supported placeholder action.");
  }

  const payload = data["payload"];
  if (payload !== undefined && !isRecord(payload)) {
    return apiError(requestId, 400, "BAD_REQUEST", "The optional payload must be an object.");
  }
  if (payload !== undefined && new TextEncoder().encode(JSON.stringify(payload)).length > 2_048) {
    return apiError(requestId, 413, "PAYLOAD_TOO_LARGE", "The placeholder payload must be 2 KB or less.");
  }

  return json({ ...placeholder(data["action"]), message: contractMessage }, requestId);
}
