import React, { useMemo, useState } from 'react';
import { useEnzime } from '../context/EnzimeContext';

export const DynDonView: React.FC = () => {
  const {
    navigate,
    archives,
    dyndonSourceZims,
    toggleDyndonSourceZim,
    dyndonScope,
    setDyndonScope,
    dyndonTopics,
    toggleDyndonTopic,
    dyndonPlannedTotalGib,
    setDyndonPlannedTotalGib,
    applyDynDonPlan,
    aiWeightsGib,
    userNotesGib,
    scratchBufferGib,
    preferences,
    updatePreferences,
  } = useEnzime();

  const [exactInputValue, setExactInputValue] = useState(dyndonPlannedTotalGib.toFixed(1));
  const [reviewModalOpen, setReviewModalOpen] = useState(false);

  const budget = preferences.deviceBudgetGib;
  const baselineTotalGib = 17.6;
  const circ = 301.59;

  const clampedTotal = Math.max(6.0, Math.min(17.6, dyndonPlannedTotalGib));
  const zimGib = Math.max(0, clampedTotal - aiWeightsGib - userNotesGib);
  const retentionPct = Math.round((clampedTotal / baselineTotalGib) * 100);
  const peakGib = clampedTotal + scratchBufferGib;
  const headroomGib = Math.max(0, budget - clampedTotal - scratchBufferGib);
  const headerHeadroomGib = Math.max(0, budget - clampedTotal);
  const savedGib = Math.max(0, baselineTotalGib - clampedTotal);
  const fitsBudget = clampedTotal <= budget;

  const zimPct = (zimGib / budget) * 100;
  const aiPct = (aiWeightsGib / budget) * 100;
  const notesPct = (userNotesGib / budget) * 100;
  const scratchPct = (scratchBufferGib / budget) * 100;
  const freePct = (headroomGib / budget) * 100;

  const zimArc = Math.min(circ, (zimGib / budget) * circ);
  const aiArc = (aiWeightsGib / budget) * circ;
  const notesArc = (userNotesGib / budget) * circ;

  const checkedTopicCount = useMemo(
    () => dyndonTopics.filter((t) => t.checked).length,
    [dyndonTopics]
  );

  const handleSliderChange = (pct: number) => {
    const nextTotal = Number(((pct / 100) * baselineTotalGib).toFixed(1));
    setDyndonPlannedTotalGib(nextTotal);
    setExactInputValue(nextTotal.toFixed(1));
  };

  const handleExactChange = (raw: string) => {
    setExactInputValue(raw);
    const parsed = parseFloat(raw);
    if (!Number.isNaN(parsed)) {
      const clamped = Math.max(6.0, Math.min(17.6, parsed));
      setDyndonPlannedTotalGib(Number(clamped.toFixed(1)));
    }
  };

  const handleTopicToggle = (topicId: string) => {
    toggleDyndonTopic(topicId);
    const toggled = dyndonTopics.map((t) =>
      t.id === topicId ? { ...t, checked: !t.checked } : t
    );
    const nextZimSum = toggled.filter((t) => t.checked).reduce((s, t) => s + t.gib, 0);
    setExactInputValue((nextZimSum + aiWeightsGib + userNotesGib).toFixed(1));
  };

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      {/* Screen Heading & Savings Summary */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <span className="lg:hidden font-label text-label-sm text-secondary uppercase">DynDon Planner</span>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
            <span className="lg:hidden">Resize collection</span>
            <span className="hidden lg:inline">ZIM Editor</span>
          </h1>
          <p className="text-body-md text-on-surface-variant max-w-prose text-pretty">
            <span className="lg:hidden">Set a storage budget or select specific topics to keep offline.</span>
            <span className="hidden lg:inline">Add, prune, resize, or stitch ZIMs.</span>
          </p>
        </div>

        <div className="hidden md:flex items-center gap-gutter-md bg-surface-container-low border border-outline-variant rounded-md px-gutter-lg py-gutter-md shrink-0">
          <div className="flex flex-col">
            <span className="font-label text-label-sm text-on-surface-variant uppercase">
              Collection footprint
            </span>
            <span className="font-mono text-mono-md text-on-surface tabular-nums">
              <span className="text-outline line-through">{baselineTotalGib.toFixed(1)} GiB</span>
              <span className="mx-gutter-xs text-outline" aria-hidden="true">
                →
              </span>
              <span className="text-primary font-semibold">{clampedTotal.toFixed(1)} GiB</span>
            </span>
          </div>
          <span className="font-mono text-mono-sm text-primary bg-success-container px-gutter-sm py-gutter-xs rounded-sm tabular-nums">
            -{savedGib.toFixed(1)} GiB saved
          </span>
        </div>
      </section>

      {/* Visual Storage Allocation Map */}
      <section
        aria-label="Device storage allocation map"
        className="hidden lg:flex bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex-col gap-gutter-lg"
      >
        <div className="flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm">
            <span className="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">
              pie_chart
            </span>
            <h2 className="font-title text-title-md text-on-surface">Storage budget map</h2>
            <span className="font-mono text-mono-sm text-secondary bg-secondary-container px-gutter-sm py-gutter-xs rounded-sm tabular-nums">
              {budget.toFixed(1)} GiB budget
            </span>
          </div>
          <div className="flex items-center gap-gutter-md font-mono text-mono-sm tabular-nums">
            <span className="text-on-surface-variant">
              Allocated: <strong className="text-on-surface">{clampedTotal.toFixed(1)} GiB</strong>
            </span>
            <span className="text-outline" aria-hidden="true">
              ·
            </span>
            <span className="text-primary">
              Headroom: <strong>{headerHeadroomGib.toFixed(1)} GiB</strong>
            </span>
          </div>
        </div>

        {/* Multi-Segment Proportional Bar */}
        <div className="flex flex-col gap-gutter-sm">
          <div
            className="relative w-full h-7 rounded-md bg-surface-container-lowest border border-outline-variant overflow-hidden flex p-0.5 gap-0.5"
            role="img"
            aria-label={`Proportional storage allocation: ${zimGib.toFixed(1)} GiB offline editions, ${aiWeightsGib.toFixed(1)} GiB local AI, ${userNotesGib.toFixed(1)} GiB user notes, ${scratchBufferGib.toFixed(1)} GiB scratch buffer`}
          >
            <div
              className="h-full rounded-l-sm bg-primary-container transition-all duration-state-change"
              style={{ width: `${Math.min(100, zimPct).toFixed(1)}%` }}
              title={`Offline editions: ${zimGib.toFixed(1)} GiB`}
            />
            <div
              className="h-full bg-secondary transition-all duration-state-change"
              style={{ width: `${aiPct.toFixed(1)}%` }}
              title={`Local AI runtime & weights: ${aiWeightsGib.toFixed(1)} GiB`}
            />
            <div
              className="h-full bg-tertiary transition-all duration-state-change"
              style={{ width: `${notesPct.toFixed(1)}%` }}
              title={`User notes & works: ${userNotesGib.toFixed(1)} GiB`}
            />
            <div
              className="h-full bg-surface-container-highest border border-dashed border-outline transition-all duration-state-change"
              style={{ width: `${scratchPct.toFixed(1)}%` }}
              title={`Peak scratch buffer: ${scratchBufferGib.toFixed(1)} GiB`}
            />
            <div className="h-full flex-1 rounded-r-sm bg-surface-container-lowest" />
          </div>

          {/* Legend */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-gutter-md pt-gutter-xs">
            <div className="flex items-center gap-gutter-sm">
              <span className="w-3 h-3 rounded-sm bg-primary-container shrink-0" />
              <div className="min-w-0">
                <span className="block font-label text-label-md text-on-surface">Offline editions</span>
                <span className="block font-mono text-mono-sm text-on-surface-variant tabular-nums">
                  {zimGib.toFixed(1)} GiB ({zimPct.toFixed(1)}%)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-gutter-sm">
              <span className="w-3 h-3 rounded-sm bg-secondary shrink-0" />
              <div className="min-w-0">
                <span className="block font-label text-label-md text-on-surface">Local AI weights</span>
                <span className="block font-mono text-mono-sm text-on-surface-variant tabular-nums">
                  {aiWeightsGib.toFixed(1)} GiB ({aiPct.toFixed(1)}%)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-gutter-sm">
              <span className="w-3 h-3 rounded-sm bg-tertiary shrink-0" />
              <div className="min-w-0">
                <span className="block font-label text-label-md text-on-surface">User notes</span>
                <span className="block font-mono text-mono-sm text-on-surface-variant tabular-nums">
                  {userNotesGib.toFixed(1)} GiB ({notesPct.toFixed(1)}%)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-gutter-sm">
              <span className="w-3 h-3 rounded-sm bg-surface-container-highest border border-dashed border-outline shrink-0" />
              <div className="min-w-0">
                <span className="block font-label text-label-md text-on-surface">Scratch buffer</span>
                <span className="block font-mono text-mono-sm text-on-surface-variant tabular-nums">
                  {scratchBufferGib.toFixed(1)} GiB (peak)
                </span>
              </div>
            </div>
            <div className="flex items-center gap-gutter-sm">
              <span className="w-3 h-3 rounded-sm bg-surface-container-lowest border border-outline-variant shrink-0" />
              <div className="min-w-0">
                <span className="block font-label text-label-md text-on-surface">Free headroom</span>
                <span className="block font-mono text-mono-sm text-primary tabular-nums">
                  {headroomGib.toFixed(1)} GiB ({freePct.toFixed(1)}%)
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Primary 12-Col Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        {/* Mobile Live Storage Summary (shown above controls on mobile, matching D01 Mobile) */}
        <article className="lg:hidden bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
          <div className="flex items-center justify-between">
            <span className="font-title text-title-md text-on-surface">Storage plan</span>
            <span
              className={`font-mono text-mono-sm px-gutter-sm py-gutter-xs rounded-sm ${
                fitsBudget ? 'text-primary bg-success-container' : 'text-tertiary bg-tertiary-container'
              }`}
            >
              {fitsBudget ? 'FITS BUDGET' : 'OVER BUDGET'}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-gutter-sm bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md">
            <div>
              <span className="block text-label-sm text-outline uppercase">Budget</span>
              <span className="font-mono text-label-lg text-on-surface tabular-nums">
                {budget.toFixed(1)} GiB
              </span>
            </div>
            <div>
              <span className="block text-label-sm text-outline uppercase">Final</span>
              <span className="font-mono text-label-lg text-primary tabular-nums">
                {clampedTotal.toFixed(1)} GiB
              </span>
            </div>
            <div>
              <span className="block text-label-sm text-outline uppercase">Peak</span>
              <span className="font-mono text-label-lg text-on-surface tabular-nums">
                {peakGib.toFixed(1)} GiB
              </span>
            </div>
          </div>
        </article>

        {/* Primary Column: Scope & Topic Recipe (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-gutter-xl">
          <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg">
            <h2 className="hidden lg:block font-title text-title-md text-on-surface">
              Scope &amp; storage budget
            </h2>

            {/* Source ZIMs to Stitch */}
            <div className="hidden sm:flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-md">
                <span className="font-label text-label-md text-on-surface">Source ZIMs to stitch</span>
                <span className="font-mono text-mono-sm text-primary tabular-nums">
                  {dyndonSourceZims.length} of {archives.length} selected
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-xs">
                {archives.map((archive) => {
                  const checked = dyndonSourceZims.includes(archive.id);
                  return (
                    <label
                      key={archive.id}
                      className="flex items-center justify-between gap-gutter-sm px-gutter-md min-h-[40px] rounded bg-surface-container-lowest border border-outline-variant cursor-pointer hover:bg-surface-container transition-colors duration-state-change"
                    >
                      <span className="flex items-center gap-gutter-sm min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDyndonSourceZim(archive.id)}
                          className="rounded border-outline text-primary-container bg-surface-container focus:ring-primary shrink-0 accent-[#34E0D4]"
                        />
                        <span
                          className={`text-body-sm truncate ${
                            checked ? 'text-on-surface' : 'text-on-surface-variant'
                          }`}
                        >
                          {archive.shortLabel}
                        </span>
                      </span>
                      <span
                        className={`font-mono text-mono-sm tabular-nums shrink-0 ${
                          checked ? 'text-on-surface-variant' : 'text-outline'
                        }`}
                      >
                        {archive.sizeGib.toFixed(1)}G
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Scope Switch */}
            <div
              className="grid grid-cols-2 gap-gutter-xs bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-xs"
              role="tablist"
              aria-label="Resize scope"
            >
              <button
                type="button"
                role="tab"
                aria-selected={dyndonScope === 'whole'}
                onClick={() => setDyndonScope('whole')}
                className={`min-h-[40px] px-gutter-md rounded font-label text-label-md transition-colors duration-state-change ${
                  dyndonScope === 'whole'
                    ? 'bg-secondary-container text-on-surface border border-outline-variant font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Whole collection
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={dyndonScope === 'selected'}
                onClick={() => setDyndonScope('selected')}
                className={`min-h-[40px] px-gutter-md rounded font-label text-label-md transition-colors duration-state-change ${
                  dyndonScope === 'selected'
                    ? 'bg-secondary-container text-on-surface border border-outline-variant font-semibold'
                    : 'text-on-surface-variant hover:text-on-surface'
                }`}
              >
                Selected domains &amp; topics
              </button>
            </div>

            {/* Retention Slider */}
            <label className="flex flex-col gap-gutter-sm bg-surface-container border border-outline-variant rounded-md p-gutter-lg">
              <div className="flex items-center justify-between gap-gutter-md">
                <span className="font-label text-label-md text-on-surface">Target retention</span>
                <span className="font-mono text-mono-md text-primary tabular-nums">
                  {retentionPct}% · {clampedTotal.toFixed(1)} GiB
                </span>
              </div>
              <div className="flex items-center gap-gutter-md min-h-[44px]">
                <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">10%</span>
                <input
                  type="range"
                  min={10}
                  max={100}
                  step={1}
                  value={retentionPct}
                  onChange={(e) => handleSliderChange(Number(e.target.value))}
                  className="w-full h-2 bg-surface-container-lowest rounded-full appearance-none cursor-pointer"
                />
                <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">100%</span>
              </div>
              <div className="hidden sm:flex justify-between font-mono text-mono-sm text-outline tabular-nums px-gutter-xs">
                <button type="button" onClick={() => handleSliderChange(35)} className="hover:text-primary">
                  Minimal
                </button>
                <button type="button" onClick={() => handleSliderChange(50)} className="hover:text-primary">
                  Compact (50%)
                </button>
                <button
                  type="button"
                  onClick={() => handleSliderChange(68)}
                  className="text-primary hover:underline"
                >
                  Balanced (68%)
                </button>
                <button type="button" onClick={() => handleSliderChange(100)} className="hover:text-primary">
                  Full
                </button>
              </div>
            </label>

            {/* Topic Recipe Checklist */}
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-md">
                <span className="font-label text-label-md text-on-surface">
                  Topic recipe · Aviation &amp; Navigation
                </span>
                <span className="font-mono text-mono-sm text-primary tabular-nums">
                  {checkedTopicCount} of {dyndonTopics.length} selected = {zimGib.toFixed(1)} GiB
                </span>
              </div>
              <div className="bg-surface-container-lowest border border-outline-variant rounded-md divide-y divide-outline-variant">
                {dyndonTopics.map((topic) => {
                  const share = zimGib > 0 ? Math.round((topic.gib / zimGib) * 100) : 0;
                  return (
                    <label
                      key={topic.id}
                      className="flex items-center justify-between gap-gutter-md min-h-[44px] px-gutter-md cursor-pointer hover:bg-surface-container transition-colors duration-state-change"
                    >
                      <div className="flex items-center gap-gutter-md">
                        <input
                          type="checkbox"
                          checked={topic.checked}
                          onChange={() => handleTopicToggle(topic.id)}
                          className="rounded border-outline text-primary-container bg-surface-container focus:ring-primary accent-[#34E0D4]"
                        />
                        <span
                          className={`text-body-md ${
                            topic.checked ? 'text-on-surface' : 'text-on-surface-variant'
                          }`}
                        >
                          {topic.name}
                        </span>
                      </div>
                      <span
                        className={`font-mono text-mono-sm tabular-nums ${
                          topic.checked ? 'text-on-surface-variant' : 'text-tertiary'
                        }`}
                      >
                        {topic.checked ? `${topic.gib.toFixed(1)} GiB · ${share}%` : `${topic.gib.toFixed(1)} GiB omitted`}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Exact GiB Override & Media Detail Policy */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Exact target (GiB)</span>
                <input
                  type="text"
                  value={exactInputValue}
                  onChange={(e) => handleExactChange(e.target.value)}
                  className="w-full min-h-[44px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-mono-md tabular-nums focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </label>

              <label className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Media detail policy</span>
                <select
                  value={preferences.mediaDetailPolicy}
                  onChange={(e) =>
                    updatePreferences({
                      mediaDetailPolicy: e.target.value as
                        | 'diagrams-compress-photos'
                        | 'full'
                        | 'diagrams-only',
                    })
                  }
                  className="w-full min-h-[44px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                >
                  <option value="diagrams-compress-photos">Keep diagrams, compress photos</option>
                  <option value="full">Full media resolution</option>
                  <option value="diagrams-only">Text &amp; diagrams only</option>
                </select>
              </label>
            </div>

            {/* Mobile Primary CTA inside section */}
            <button
              type="button"
              onClick={() => setReviewModalOpen(true)}
              className="lg:hidden w-full inline-flex items-center justify-center min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container font-label text-label-lg font-semibold"
            >
              Review &amp; apply plan
            </button>
          </section>
        </div>

        {/* Secondary Column: Visual Storage Donut & Review (5 cols) */}
        <div className="hidden lg:flex lg:col-span-5 flex-col gap-gutter-xl">
          <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg">
            <header className="flex items-start justify-between gap-gutter-md">
              <div>
                <h2 className="font-title text-title-md text-on-surface">Shared storage plan</h2>
                <p className="text-body-sm text-on-surface-variant">
                  Protects local AI weights &amp; user notes
                </p>
              </div>
              <span
                className={`font-mono text-mono-sm px-gutter-sm py-gutter-xs rounded-sm shrink-0 ${
                  fitsBudget
                    ? 'text-primary bg-success-container'
                    : 'text-tertiary bg-tertiary-container'
                }`}
              >
                {fitsBudget ? 'FITS BUDGET' : 'OVER BUDGET'}
              </span>
            </header>

            {/* SVG Donut Chart + Key Metrics */}
            <div className="flex flex-col sm:flex-row items-center gap-gutter-lg bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg">
              <div className="relative w-[132px] h-[132px] shrink-0 flex items-center justify-center">
                <svg
                  viewBox="0 0 120 120"
                  className="w-full h-full -rotate-90"
                  role="img"
                  aria-label={`Storage ring: ${clampedTotal.toFixed(1)} GiB planned of ${budget.toFixed(1)} GiB budget`}
                >
                  <circle cx="60" cy="60" r="48" fill="none" stroke="#1E2438" strokeWidth="14" />
                  <circle
                    cx="60"
                    cy="60"
                    r="48"
                    fill="none"
                    stroke="#34E0D4"
                    strokeWidth="14"
                    strokeDasharray={`${zimArc.toFixed(1)} ${circ}`}
                    strokeDashoffset="0"
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="48"
                    fill="none"
                    stroke="#BCC3FF"
                    strokeWidth="14"
                    strokeDasharray={`${aiArc.toFixed(1)} ${circ}`}
                    strokeDashoffset={(-zimArc).toFixed(1)}
                  />
                  <circle
                    cx="60"
                    cy="60"
                    r="48"
                    fill="none"
                    stroke="#FFC47C"
                    strokeWidth="14"
                    strokeDasharray={`${notesArc.toFixed(1)} ${circ}`}
                    strokeDashoffset={(-(zimArc + aiArc)).toFixed(1)}
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-headline-sm text-on-surface tabular-nums">
                    {clampedTotal.toFixed(1)}
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    GiB / {budget.toFixed(1)}
                  </span>
                </div>
              </div>

              <div className="flex-1 w-full grid grid-cols-1 gap-gutter-sm">
                <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-xs">
                  <span className="text-label-sm text-on-surface-variant uppercase">Budget</span>
                  <span className="font-mono text-title-md text-on-surface tabular-nums">
                    {budget.toFixed(1)} GiB
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-xs">
                  <span className="text-label-sm text-on-surface-variant uppercase">Final</span>
                  <span className="font-mono text-title-md text-primary tabular-nums">
                    {clampedTotal.toFixed(1)} GiB
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-label-sm text-on-surface-variant uppercase">Peak</span>
                  <span className="font-mono text-title-md text-on-surface tabular-nums">
                    {peakGib.toFixed(1)} GiB
                  </span>
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-gutter-xs text-body-sm text-on-surface-variant">
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-gutter-sm">
                  <span className="w-2.5 h-2.5 rounded-full bg-primary-container inline-block" />
                  <span>Offline editions ({checkedTopicCount} topics)</span>
                </span>
                <span className="font-mono text-on-surface tabular-nums">{zimGib.toFixed(1)} GiB</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-gutter-sm">
                  <span className="w-2.5 h-2.5 rounded-full bg-secondary inline-block" />
                  <span>Local AI runtime &amp; weights</span>
                </span>
                <span className="font-mono text-on-surface tabular-nums">
                  {aiWeightsGib.toFixed(1)} GiB
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-gutter-sm">
                  <span className="w-2.5 h-2.5 rounded-full bg-tertiary inline-block" />
                  <span>User notes &amp; works</span>
                </span>
                <span className="font-mono text-on-surface tabular-nums">
                  {userNotesGib.toFixed(1)} GiB
                </span>
              </div>
              <div className="flex items-center justify-between pt-gutter-xs border-t border-outline-variant text-on-surface-variant">
                <span>Reserved scratch buffer (peak)</span>
                <span className="font-mono tabular-nums">{scratchBufferGib.toFixed(1)} GiB</span>
              </div>
            </div>

            <footer className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
              <button
                type="button"
                onClick={() => setReviewModalOpen(true)}
                className="w-full inline-flex items-center justify-center min-h-[44px] px-gutter-xl rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change font-label text-label-lg font-semibold"
              >
                Review &amp; apply plan
              </button>
              <button
                type="button"
                onClick={() => navigate('D08')}
                className="w-full inline-flex items-center justify-center min-h-[44px] px-gutter-xl rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:bg-surface-container-high transition-colors duration-state-change font-label text-label-lg"
              >
                Stitch &amp; export ZIM
              </button>
            </footer>
          </article>
        </div>
      </div>

      {/* D03 · Review & Apply Plan Modal */}
      {reviewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg bg-black/70 backdrop-blur-xs">
          <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl max-w-lg w-full flex flex-col gap-gutter-lg">
            <header className="flex items-start justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-primary uppercase">D03 · Review Plan</span>
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Apply DynDon storage plan
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                aria-label="Close review modal"
                className="w-[36px] h-[36px] rounded bg-surface-container text-on-surface-variant flex items-center justify-center border border-outline-variant"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm font-mono text-mono-sm tabular-nums">
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Scope mode</span>
                <span className="text-on-surface">
                  {dyndonScope === 'whole' ? 'Whole collection' : `${checkedTopicCount} selected topics`}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Target retention</span>
                <span className="text-primary">{retentionPct}%</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Offline editions size</span>
                <span className="text-on-surface">{zimGib.toFixed(1)} GiB</span>
              </div>
              <div className="flex justify-between">
                <span className="text-on-surface-variant">Protected AI + Notes</span>
                <span className="text-secondary">{(aiWeightsGib + userNotesGib).toFixed(1)} GiB</span>
              </div>
              <div className="flex justify-between pt-gutter-xs border-t border-outline-variant">
                <span className="text-on-surface-variant">Peak scratch footprint</span>
                <span className={fitsBudget ? 'text-primary' : 'text-tertiary'}>
                  {peakGib.toFixed(1)} GiB / {budget.toFixed(1)} GiB budget
                </span>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                className="min-h-[40px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant font-label text-label-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  applyDynDonPlan('resize');
                  setReviewModalOpen(false);
                  navigate('R01');
                }}
                className="min-h-[40px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg font-semibold"
              >
                Apply &amp; open Library
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
