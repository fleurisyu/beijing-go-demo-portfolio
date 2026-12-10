import { Component, type ReactNode } from "react";
import { Link } from "react-router";
import { useLanguage } from "@/lib/language";

function PageError() {
  const { copy } = useLanguage();
  return (
    <section className="space-y-4" role="alert">
      <h1 className="page-title">{copy.errorTitle}</h1>
      <p>{copy.errorDescription}</p>
      <div className="flex flex-wrap gap-2">
        <button type="button" className="action" onClick={() => window.location.reload()}>
          {copy.retry}
        </button>
        <Link className="action" to="/">{copy.goHome}</Link>
      </div>
    </section>
  );
}

export class PageBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: Error) {
    console.error(error);
  }

  override render() {
    return this.state.failed ? <PageError /> : this.props.children;
  }
}
