export const amapStyle = "amap://styles/normal";
const credentialPattern = /^[A-Za-z0-9_-]{16,128}$/;

export function mapProvider(env: NodeJS.ProcessEnv): string {
  return env["MAP_PROVIDER"]?.trim() || "amap";
}

export function amapCredentials(env: NodeJS.ProcessEnv) {
  const key = env["AMAP_JS_KEY"]?.trim();
  const securityCode = env["AMAP_SECURITY_JS_CODE"]?.trim();
  if (!key || !securityCode || !credentialPattern.test(key) || !credentialPattern.test(securityCode)) return null;
  if (key === securityCode || /^(?:sk-|sb_secret_)/.test(key)) return null;
  return { key, securityCode };
}
