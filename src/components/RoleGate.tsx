import type { ReactNode } from "react";
import { fill, useLanguage } from "@/lib/language";
import { useRole } from "@/lib/role";
import type { Role } from "@/types";
import { EmptyState } from "./ui-kit";
import { UserCenterLink } from "./UserCenterLink";

export function RoleGate({ expected, children }: { expected: Role; children: ReactNode }) {
  const { copy } = useLanguage();
  const { role } = useRole();
  if (role === expected) return children;

  return (
    <EmptyState title={copy[expected]} hint={fill(copy.accountRoleGate, copy[expected])}>
      <UserCenterLink expected={expected} />
    </EmptyState>
  );
}
