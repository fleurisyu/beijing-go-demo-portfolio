import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter } from "react-router";
import { App } from "./App";
import { BetaAuthProvider, useBetaAuth } from "./lib/betaAuth";
import { betaEnabled } from "./lib/betaConfig";
import { DemoSessionProvider } from "./lib/demoSession";
import { LanguageProvider } from "./lib/language";
import { RoleProvider } from "./lib/role";
import { initializeDemoData } from "./lib/storage";
import "./styles.css";
import "./styles/discovery.css";
import "./styles/transactions.css";
import "./styles/final.css";
import "./styles/entry.css";
import "./styles/beta.css";
import "./styles/public-release.css";

const root = document.getElementById("root");
if (!root) throw new Error("Missing application root.");
if (betaEnabled) document.documentElement.dataset["beta"] = "true";

function BetaWorkspace() {
  const auth = useBetaAuth();
  return (
    <RoleProvider key={auth?.session?.user.id ?? "signed-out"} demo={false} allowGuide={Boolean(auth?.accountRole === "guide")}>
      <DemoSessionProvider restore={false}><App /></DemoSessionProvider>
    </RoleProvider>
  );
}

initializeDemoData();
createRoot(root).render(
  <StrictMode>
    <BrowserRouter>
      <LanguageProvider>
        {betaEnabled ? <BetaAuthProvider><BetaWorkspace /></BetaAuthProvider> : <RoleProvider>
          <DemoSessionProvider><App /></DemoSessionProvider>
        </RoleProvider>}
      </LanguageProvider>
    </BrowserRouter>
  </StrictMode>,
);
