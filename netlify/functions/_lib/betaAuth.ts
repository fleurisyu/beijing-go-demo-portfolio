import { isRecord } from "./schema";



const uuid = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

export function bearerToken(request: Request) {
  return /^Bearer ([\w-]+\.[\w-]+\.[\w-]+)$/i.exec(request.headers.get("authorization") ?? "")?.[1];
}

export function betaService(env: NodeJS.ProcessEnv) {
  const project = env["PUBLIC_PROJECT_URL"]?.trim();
  if (!project || !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(project)) return null;
  const key = env["PUBLIC_PROJECT_KEY"]?.trim();
  if (!key || !/^sb_publishable_[\w-]+$/.test(key)) return null;

  return (path: string, init: RequestInit = {}, token?: string) => {
    const headers = new Headers(init.headers);
    headers.set("apikey", key);
    const authorization = token;
    if (authorization) headers.set("authorization", "Bearer " + authorization);
    return fetch(project + path, { ...init, headers, redirect: "error" });
  };
}

export async function verifyBetaIdentity(service: NonNullable<ReturnType<typeof betaService>>, token: string, signal: AbortSignal) {
  const response = await service("/auth/v1/user", { signal }, token);
  if (response.status === 401 || response.status === 403 || response.status === 404) return null;
  if (!response.ok) throw new Error("AUTH_UNAVAILABLE");
  const data: unknown = await response.json();
  if (!isRecord(data) || typeof data["id"] !== "string" || !uuid.test(data["id"])) throw new Error("AUTH_RESPONSE");
  return data["id"];
}
