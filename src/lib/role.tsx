import { createContext, useContext, useState, type ReactNode } from "react";
import type { Role } from "@/types";
import { readRole, saveRole } from "./storage";

type DemoRole = { adminView: boolean; setAdminView: (active: boolean) => void; role: Role; setRole: (role: Role) => void };
const RoleContext = createContext<DemoRole | null>(null);

export function RoleProvider({ children, demo = true, allowGuide = false }: { children: ReactNode; demo?: boolean; allowGuide?: boolean }) {
  const [role, setCurrentRole] = useState(() => demo ? readRole() : "visitor");

  const [adminView, setAdminView] = useState(!demo);
  function setRole(next: Role) {
    if (!demo && next === "guide" && !allowGuide) return;
    setAdminView(false);
    setCurrentRole(next);
    if (demo) saveRole(next);
  }

  return <RoleContext.Provider value={{ adminView, setAdminView, role: !demo && !allowGuide ? "visitor" : role, setRole }}>{children}</RoleContext.Provider>;
}

export function useRole() {
  const role = useContext(RoleContext);
  if (!role) throw new Error("Role provider missing.");
  return role;
}
