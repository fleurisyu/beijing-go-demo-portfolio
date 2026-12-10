export const betaEnabled = import.meta.env["VITE_BETA_AUTH_ENABLED"] === "true";
export const wechatEnabled = betaEnabled && import.meta.env["VITE_WECHAT_LOGIN_ENABLED"] === "true";
