export const LLM_TIMEOUT_MS = 8_000;
export const LLM_MAX_TOKENS = 1_200;
export const LLM_MAX_REQUEST_BYTES = 10_240;
export const LLM_TEMPERATURE = 0.4;
export const AI_DAILY_LIMIT = 5;
export const AI_SITE_DAILY_LIMIT = 100;
export const TOOL_TIMEOUT_MS = 1_500;

export interface AiConfig {
  llm: { endpoint: URL; apiKey: string; model: string; timeoutMs: number; maxTokens: number };
  quota: { userLimit: number; siteLimit: number };
  toolTimeoutMs: number;
  debug: boolean;
}

function boundedInteger(raw: string | undefined, maximum: number): number {
  const count = Number(raw);
  return Number.isInteger(count) && count >= 1 && count <= maximum ? count : maximum;
}

export function readAiConfig(env: NodeJS.ProcessEnv): AiConfig | null {
  const apiKey = env["LLM_API_KEY"]?.trim();
  if (!apiKey || !/^sk-[A-Za-z0-9_-]+$/.test(apiKey)) return null;

  return {
    llm: {
      endpoint: new URL("https://api.deepseek.com/chat/completions"),
      model: "deepseek-flash",
      apiKey,
      timeoutMs: boundedInteger(env["LLM_TIMEOUT_MS"], LLM_TIMEOUT_MS),
      maxTokens: boundedInteger(env["LLM_MAX_TOKENS"], LLM_MAX_TOKENS),
    },
    quota: {
      userLimit: boundedInteger(env["AI_DAILY_LIMIT"], AI_DAILY_LIMIT),
      siteLimit: boundedInteger(env["AI_SITE_DAILY_LIMIT"], AI_SITE_DAILY_LIMIT),
    },
    toolTimeoutMs: boundedInteger(env["TOOL_TIMEOUT_MS"], TOOL_TIMEOUT_MS),
    debug: env["LOG_LEVEL"] === "debug",
  };
}
