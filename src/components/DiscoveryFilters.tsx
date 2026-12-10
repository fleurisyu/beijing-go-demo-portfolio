import { useId, useState, type ReactNode } from "react";
import { useLanguage } from "@/lib/language";

type Option = { value: string; label: string };

export function FilterSelect({
  label, value, options, onChange, includeAll = true,
}: {
  label: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
  includeAll?: boolean;
}) {
  const { copy } = useLanguage();
  return (
    <label className="filter-field">
      <span>{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value)}>
        {includeAll && <option value="">{copy.allOptions}</option>}
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

export function FilterOptions({
  label, options, selected, toggle,
}: {
  label: string;
  options: Option[];
  selected: string[];
  toggle: (value: string) => void;
}) {
  return (
    <fieldset className="filter-options">
      <legend>{label}</legend>
      <div className="interest-options">
        {options.map((option) => (
          <label key={option.value}>
            <input type="checkbox" checked={selected.includes(option.value)}
              onChange={() => toggle(option.value)} />
            {option.label}
          </label>
        ))}
      </div>
    </fieldset>
  );
}

export function DiscoveryFilters({ children, count }: { children: ReactNode; count: number }) {
  const [expanded, setExpanded] = useState(false);
  const controlsId = useId();
  const { copy } = useLanguage();
  return (
    <aside className="discovery-filters" aria-label={copy.filter}>
      <h2 className="card-title">{copy.filter}</h2>
      <button type="button" className="filter-toggle" aria-controls={controlsId}
        aria-expanded={expanded} onClick={() => setExpanded(!expanded)}>
        {copy.filter}{count > 0 && " (" + count + ")"}
      </button>
      <div id={controlsId} className="filter-controls">{children}</div>
    </aside>
  );
}
