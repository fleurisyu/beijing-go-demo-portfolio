import { useEffect, type ReactNode } from "react";
import { Link } from "react-router";
import { EmptyState } from "@/components/ui-kit";
import { useLanguage } from "@/lib/language";

export function usePageTitle(title: string) {
  const { copy } = useLanguage();

  useEffect(() => {
    document.title = `${title} · ${copy.appName}`;
  }, [title, copy.appName]);
}

export function Placeholder({
  title,
  note,
  children,
  headingClassName,
}: {
  title: string;
  note?: string;
  children?: ReactNode;
  headingClassName?: string | undefined;
}) {
  const { copy } = useLanguage();
  usePageTitle(title);

  return (
    <section className="space-y-4">
      <div className={headingClassName}>
        <h1 className="page-title">{title}</h1>
        {note && <p className="mt-2 text-muted-foreground">{note}</p>}
      </div>
      {children ?? (
        <EmptyState title={copy.noContent} hint={copy.emptyHint}>
          <Link className="action" to="/">{copy.goHome}</Link>
        </EmptyState>
      )}
    </section>
  );
}
