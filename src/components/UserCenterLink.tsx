import { Link, useLocation } from "react-router";
import { useLanguage } from "@/lib/language";
import type { Role } from "@/types";

export function UserCenterLink({ expected }: { expected: Role }) {
  const { copy } = useLanguage();
  const { pathname, search, hash } = useLocation();

  return (
    <Link className="action" to="/me" state={{ next: pathname + search + hash, expected }}>
      {copy.userCenter}
    </Link>
  );
}
