import React, { useState } from 'react';
import { useEnzime, type SearchPreset } from '../context/EnzimeContext';

/** The choices the search can really apply: which ZIM, titles or full text, and notes. */
export const SearchOptions: React.FC<{
  value: SearchPreset;
  onChange: (next: SearchPreset) => void;
  /** The ZIM "this ZIM" means; without one the choice of ZIM is a list. */
  zimId?: string;
}> = ({ value, onChange, zimId }) => {
  const { archives } = useEnzime();
  return (
    <div className="flex flex-col gap-gutter-sm text-body-sm text-on-surface">
      <label className="flex flex-wrap items-center gap-gutter-sm">
        <span className="font-label text-label-md text-on-surface-variant">Search in</span>
        <select
          value={value.zimId}
          onChange={(e) => onChange({ ...value, zimId: e.target.value })}
          className="min-h-[40px] max-w-full px-gutter-sm rounded border border-outline-variant text-body-sm focus:border-primary focus:outline-none"
        >
          <option value="">All my ZIMs</option>
          {archives
            .filter((a) => !zimId || a.id === zimId)
            .map((a) => (
              <option key={a.id} value={a.id}>
                {zimId ? 'This ZIM only' : a.title}
              </option>
            ))}
        </select>
      </label>
      <label className="flex items-center gap-gutter-sm min-h-[36px]">
        <input
          type="checkbox"
          checked={value.titlesOnly}
          onChange={(e) => onChange({ ...value, titlesOnly: e.target.checked })}
        />
        <span>Match article titles only, not the words inside articles</span>
      </label>
      <label className="flex items-center gap-gutter-sm min-h-[36px]">
        <input
          type="checkbox"
          checked={value.includeNotes}
          onChange={(e) => onChange({ ...value, includeNotes: e.target.checked })}
        />
        <span>Include my notes and highlights</span>
      </label>
    </div>
  );
};

/** The search bar on a ZIM's first page, with the advanced choices folded away under it. */
export const ZimSearchBar: React.FC<{ zimId: string; zimTitle: string }> = ({ zimId, zimTitle }) => {
  const { navigate } = useEnzime();
  const [preset, setPreset] = useState<SearchPreset>({ query: '', zimId, titlesOnly: false, includeNotes: true });
  const [open, setOpen] = useState(false);
  return (
    <form
      role="search"
      aria-label={`Search ${zimTitle}`}
      onSubmit={(e) => {
        e.preventDefault();
        navigate('R04', { search: { ...preset, query: preset.query.trim() } });
      }}
      className="flex flex-col gap-gutter-sm bg-surface-container-low border border-outline-variant rounded-lg p-gutter-md"
    >
      <div className="flex items-center gap-gutter-sm">
        <input
          type="search"
          value={preset.query}
          onChange={(e) => setPreset({ ...preset, query: e.target.value })}
          placeholder="Search this ZIM"
          aria-label="Search this ZIM"
          className="flex-1 min-w-0 min-h-[44px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md placeholder:text-outline focus:border-primary focus:outline-none"
        />
        <button
          type="submit"
          className="shrink-0 inline-flex items-center gap-1 min-h-[44px] px-gutter-md rounded bg-primary-container text-on-primary-container font-label text-label-lg font-semibold"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">search</span>
          Search
        </button>
      </div>
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((v) => !v)}
        className="self-start inline-flex items-center gap-1 min-h-[36px] font-label text-label-md text-primary"
      >
        <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
          {open ? 'expand_less' : 'expand_more'}
        </span>
        Advanced search
      </button>
      {open && <SearchOptions value={preset} onChange={setPreset} zimId={zimId} />}
    </form>
  );
};
