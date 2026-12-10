import React, { useEffect, useMemo, useState } from 'react';
import { useEnzime } from '../context/EnzimeContext';
import { platform } from '../platform';
import {
  buildThemeShareUrl,
  cloneThemeForEditing,
  ensureReadableColors,
  nudgeFillToContrast,
  LABEL_MIN_CONTRAST,
  computeContrastRatio,
  encodeThemeShareCode,
  exportThemeToJsonString,
  themeFileName,
  MATERIAL_OPTIONS,
  pickReadableOnColor,
  THEME_FONT_CHOICES,
} from '../lib/themes';
import {
  EnzimeThemeDefinition,
  ThemeCategoryId,
  ThemeColors,
  ThemeMaterialId,
} from '../types/enzime';

type GalleryFilter = 'all' | ThemeCategoryId;

const COLOR_SLOTS: Array<{ key: keyof ThemeColors; label: string; hint: string }> = [
  { key: 'background', label: 'Page background', hint: 'Behind everything' },
  { key: 'surfaceLow', label: 'Panels & Sidebar', hint: 'Menus and main cards' },
  { key: 'surface', label: 'Cards', hint: 'Rows inside cards' },
  { key: 'surfaceHigh', label: 'Hover / Elevated', hint: 'Pop-ups' },
  { key: 'surfaceLowest', label: 'Inputs & Wells', hint: 'Search boxes' },
  { key: 'text', label: 'Main text', hint: 'Headings and main words' },
  { key: 'textMuted', label: 'Quieter text', hint: 'Descriptions' },
  { key: 'primary', label: 'Main accent', hint: 'Main buttons and the word light' },
  { key: 'secondary', label: 'Second accent', hint: 'Tabs and highlights' },
  { key: 'tertiary', label: 'Third accent', hint: 'Cautions and warm notes' },
  { key: 'outlineVariant', label: 'Borders & Rules', hint: 'Card borders and dividers' },
];

export const ThemeStudioView: React.FC = () => {
  const {
    activeTheme,
    allThemes,
    selectTheme,
    saveCustomTheme,
    deleteCustomTheme,
    importThemeFromText,
    setPreviewTheme,
    showToast,
  } = useEnzime();

  const [studioTab, setStudioTab] = useState<'gallery' | 'customize' | 'share'>('gallery');
  const [filter, setFilter] = useState<GalleryFilter>('all');
  const [draft, setDraft] = useState<EnzimeThemeDefinition>(() =>
    activeTheme.isBuiltIn ? cloneThemeForEditing(activeTheme) : { ...activeTheme }
  );
  const [livePreviewEnabled, setLivePreviewEnabled] = useState(false);

  // Import / Share controls
  const [importText, setImportText] = useState('');
  const [importError, setImportError] = useState<string | null>(null);
  const [copiedMode, setCopiedMode] = useState<'code' | 'link' | 'json' | null>(null);

  // Clean up live preview when leaving the studio
  useEffect(() => {
    return () => {
      setPreviewTheme(null);
    };
  }, [setPreviewTheme]);

  // Apply live preview when customizing
  useEffect(() => {
    if (studioTab === 'customize' && livePreviewEnabled) {
      setPreviewTheme(draft);
    } else {
      setPreviewTheme(null);
    }
  }, [studioTab, livePreviewEnabled, draft, setPreviewTheme]);

  const filteredThemes = useMemo(() => {
    if (filter === 'all') return allThemes;
    return allThemes.filter((t) => t.category === filter);
  }, [allThemes, filter]);

  const customCount = useMemo(() => allThemes.filter((t) => !t.isBuiltIn).length, [allThemes]);

  const openCustomizerWith = (theme: EnzimeThemeDefinition, forceClone = false) => {
    const next =
      theme.isBuiltIn || forceClone
        ? cloneThemeForEditing(theme)
        : {
            ...theme,
            colors: { ...theme.colors },
            typography: { ...theme.typography },
            geometry: { ...theme.geometry },
          };
    setDraft(next);
    setLivePreviewEnabled(true);
    setStudioTab('customize');
  };

  const updateDraftColor = (key: keyof ThemeColors, value: string) => {
    setDraft((prev) => {
      const nextColors = { ...prev.colors, [key]: value };
      if (key === 'primary') {
        nextColors.onPrimary = pickReadableOnColor(value);
      }
      return { ...prev, colors: nextColors };
    });
  };

  const updateDraftMaterial = (material: ThemeMaterialId) => {
    setDraft((prev) => {
      const geo = { ...prev.geometry };
      if (material === 'brutalist') {
        geo.radiusPx = 0;
        geo.borderWidthPx = 2;
        geo.blurPx = 0;
        geo.shadowStrength = 100;
      } else if (material === 'glassmorphic') {
        geo.blurPx = Math.max(14, geo.blurPx);
        geo.radiusPx = Math.max(12, geo.radiusPx);
      } else if (material === 'acrylic') {
        geo.blurPx = Math.max(12, geo.blurPx);
        geo.textureOpacity = Math.max(20, geo.textureOpacity);
      } else if (material === 'neumorphic') {
        geo.radiusPx = Math.max(16, geo.radiusPx);
        geo.borderWidthPx = 0;
        geo.shadowStrength = Math.max(60, geo.shadowStrength);
      } else if (material === 'parchment') {
        geo.textureOpacity = Math.max(40, geo.textureOpacity);
      }
      return {
        ...prev,
        material,
        motion: material === 'kinetic' ? 'kinetic' : prev.motion === 'kinetic' ? 'subtle' : prev.motion,
        geometry: geo,
      };
    });
  };

  const handleSaveCustom = () => {
    saveCustomTheme(draft, true);
    setLivePreviewEnabled(false);
    setStudioTab('gallery');
  };

  const saveThemeFile = (theme: EnzimeThemeDefinition) => {
    platform.exportFile
      .saveText(themeFileName(theme), 'application/json', exportThemeToJsonString(theme))
      .then((res) => {
        if (!res.ok) showToast(res.error);
        else showToast(res.value.savedTo ? `Saved to ${res.value.savedTo}` : `"${theme.name}" saved as a file`);
      })
      .catch(() => showToast('The theme file was not saved.'));
  };

  const handleCopy = async (kind: 'code' | 'link' | 'json', themeToShare: EnzimeThemeDefinition) => {
    const content =
      kind === 'code'
        ? encodeThemeShareCode(themeToShare)
        : kind === 'link'
        ? buildThemeShareUrl(themeToShare)
        : exportThemeToJsonString(themeToShare);
    try {
      const copied = await platform.exportFile.copyText(content);
      if (!copied.ok) throw new Error(copied.error);
      setCopiedMode(kind);
      window.setTimeout(() => setCopiedMode(null), 2200);
      showToast(
        kind === 'link'
          ? `Link to "${themeToShare.name}" copied`
          : kind === 'code'
          ? `Code for "${themeToShare.name}" copied`
          : `"${themeToShare.name}" copied as text`
      );
    } catch {
      showToast('Copying did not work here. Select the text in the box below and copy it.');
    }
  };

  const handleNativeShare = async (themeToShare: EnzimeThemeDefinition) => {
    const url = buildThemeShareUrl(themeToShare);
    if (platform.exportFile.share) {
      // Backing out of the share sheet is a choice, not a failure: nothing more to do.
      await platform.exportFile.share({
        title: `EnZIME Theme: ${themeToShare.name}`,
        text: `Try the "${themeToShare.name}" theme in EnZIME`,
        url,
      });
      return;
    }
    await handleCopy('link', themeToShare);
  };

  const handleImportSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setImportError(null);
    const res = importThemeFromText(importText);
    if (!res.ok) {
      setImportError(res.error || 'That theme did not load.');
      return;
    }
    setImportText('');
    setStudioTab('gallery');
    setFilter('custom');
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportError(null);
    const text = await file.text();
    const res = importThemeFromText(text);
    if (!res.ok) {
      setImportError(res.error || 'That file is not an EnZIME theme.');
    } else {
      setStudioTab('gallery');
      setFilter('custom');
    }
    e.target.value = '';
  };

  // Live WCAG contrast ratios for customizer
  const textContrast = computeContrastRatio(draft.colors.text, draft.colors.background);
  const buttonContrast = computeContrastRatio(draft.colors.onPrimary, draft.colors.primary);

  const shareTarget = studioTab === 'customize' ? draft : activeTheme;

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      {/* Header */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface text-balance">
            Themes
          </h1>
          <p className="text-body-md text-on-surface-variant max-w-2xl">
            {allThemes.length} looks, each in light and dark. Tap one to wear it. Change any colour,
            then keep it as a file or pass it on as a link.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={() => openCustomizerWith(activeTheme, true)}
            className="inline-flex items-center justify-center gap-gutter-xs min-h-[42px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              brush
            </span>
            <span>Change this one</span>
          </button>
          <button
            type="button"
            onClick={() => saveThemeFile(activeTheme)}
            className="inline-flex items-center justify-center gap-gutter-xs min-h-[42px] px-gutter-md rounded bg-surface-container text-on-surface border border-outline-variant hover:border-primary font-label text-label-md whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              download
            </span>
            <span>Save as file</span>
          </button>
        </div>
      </section>

      {/* Top Mode Switcher */}
      <div
        role="tablist"
        aria-label="Theme sections"
        className="grid grid-cols-3 sm:flex sm:flex-wrap items-center gap-1 p-1 bg-surface-container-low border border-outline-variant rounded-md w-full sm:w-fit"
      >
        {(
          [
            { id: 'gallery', label: `All ${allThemes.length}`, icon: 'grid_view' },
            { id: 'customize', label: 'Make your own', icon: 'tune' },
            { id: 'share', label: 'Share', icon: 'share' },
          ] as const
        ).map((tab) => {
          const active = studioTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setStudioTab(tab.id);
                if (tab.id !== 'customize') setPreviewTheme(null);
              }}
              className={`inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-sm sm:px-gutter-md rounded font-label text-label-md transition-colors whitespace-nowrap shrink-0 ${
                active
                  ? 'bg-primary-container text-on-primary-container font-semibold'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                {tab.icon}
              </span>
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* ── TAB 1: THEME GALLERY ──────────────────────────────────── */}
      {studioTab === 'gallery' && (
        <div className="flex flex-col gap-gutter-lg">
          {/* Category Filter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-xs overflow-x-auto sm:flex-wrap sm:overflow-visible -mx-gutter-lg px-gutter-lg sm:mx-0 sm:px-0 [scrollbar-width:none] max-w-[100vw]">
              {(
                [
                  { id: 'all', label: 'All' },
                  { id: 'reading', label: 'Reading' },
                  { id: 'design', label: 'Materials' },
                  { id: 'seasonal', label: 'Seasons' },
                  { id: 'custom', label: `Yours (${customCount})` },
                ] as const
              ).map((c) => {
                const isSelected = filter === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setFilter(c.id)}
                    className={`min-h-[36px] px-gutter-md rounded border font-label text-label-sm transition-colors whitespace-nowrap shrink-0 ${
                      isSelected
                        ? 'bg-secondary-container text-primary border-primary font-semibold'
                        : 'bg-surface-container text-on-surface-variant border-outline-variant hover:text-on-surface'
                    }`}
                  >
                    {c.label}
                  </button>
                );
              })}
            </div>

            <span className="text-body-sm text-on-surface-variant">
              Wearing: <strong className="text-on-surface">{activeTheme.name}</strong>
            </span>
          </div>

          {filteredThemes.length === 0 ? (
            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
              <span className="material-symbols-outlined text-primary text-[32px]" aria-hidden="true">
                palette
              </span>
              <p className="text-body-md text-on-surface-variant max-w-md">
                No themes of your own here. Change any theme above, or bring in one somebody shared.
              </p>
              <div className="flex flex-wrap gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => openCustomizerWith(activeTheme, true)}
                  className="min-h-[40px] px-gutter-lg rounded bg-primary-container text-on-primary-container font-label text-label-md font-semibold"
                >
                  Make a theme
                </button>
                <button
                  type="button"
                  onClick={() => setStudioTab('share')}
                  className="min-h-[40px] px-gutter-lg rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-md"
                >
                  Bring in a theme
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-2 xl:grid-cols-3 gap-gutter-sm sm:gap-gutter-lg">
              {filteredThemes.map((theme) => {
                const isCurrent = activeTheme.id === theme.id;
                // The card shows the theme the way the app would actually draw it.
                const shown = ensureReadableColors(theme.colors);
                const chipFill = nudgeFillToContrast(shown.primary, shown.onPrimary, LABEL_MIN_CONTRAST);
                const radiusStyle = theme.material === 'brutalist' ? 0 : Math.min(14, theme.geometry.radiusPx);

                return (
                  <article
                    key={theme.id}
                    className={`bg-surface-container-low border rounded-lg p-gutter-sm sm:p-gutter-lg flex flex-col justify-between gap-gutter-sm sm:gap-gutter-md transition-all min-w-0 ${
                      isCurrent ? 'border-primary ring-2 ring-primary/35' : 'border-outline-variant hover:border-primary/60'
                    }`}
                  >
                    <div className="flex flex-col gap-gutter-md">
                      {/* Visual Live Mini-App Specimen */}
                      <button
                        type="button"
                        onClick={() => selectTheme(theme.id)}
                        className="w-full text-left overflow-hidden border transition-transform hover:scale-[1.01] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                        style={{
                          backgroundColor: shown.background,
                          borderColor:
                            theme.material === 'brutalist'
                              ? shown.text
                              : shown.outlineVariant,
                          borderWidth: `${Math.max(1, theme.geometry.borderWidthPx)}px`,
                          borderRadius: `${radiusStyle}px`,
                          boxShadow:
                            theme.material === 'brutalist'
                              ? `4px 4px 0px ${shown.text}`
                              : theme.material === 'neumorphic'
                              ? '-4px -4px 10px rgba(255,255,255,0.75), 4px 4px 10px rgba(138,155,179,0.4)'
                              : undefined,
                        }}
                      >
                        <div className="p-3.5 flex flex-col gap-2.5">
                          <div className="flex items-center justify-between gap-2">
                            <span
                              className="text-[13px] font-bold tracking-tight truncate"
                              style={{
                                color: shown.text,
                                fontFamily: theme.typography.displayFont,
                              }}
                            >
                              {theme.name}
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              <span
                                className="w-3 h-3 rounded-full"
                                style={{ backgroundColor: shown.primary }}
                              />
                              <span
                                className="w-3 h-3 rounded-full"
                                style={{ backgroundColor: shown.secondary }}
                              />
                              <span
                                className="w-3 h-3 rounded-full"
                                style={{ backgroundColor: shown.tertiary }}
                              />
                            </div>
                          </div>

                          <div
                            className="p-2.5 flex items-center justify-between gap-2 border"
                            style={{
                              backgroundColor: shown.surfaceLow,
                              borderColor:
                                theme.material === 'brutalist'
                                  ? shown.text
                                  : shown.outlineVariant,
                              borderRadius: `${Math.max(0, radiusStyle - 3)}px`,
                            }}
                          >
                            <div className="min-w-0">
                              <div
                                className="text-[11px] font-semibold truncate"
                                style={{
                                  color: shown.text,
                                  fontFamily: theme.typography.editorialFont,
                                }}
                              >
                                Field Wound Irrigation
                              </div>
                              <div
                                className="text-[10px] truncate"
                                style={{
                                  color: shown.textMuted,
                                  fontFamily: theme.typography.bodyFont,
                                }}
                              >
                                Potable water · 5–8 psi lavage
                              </div>
                            </div>
                            <span
                              className="px-2 py-1 text-[10px] font-semibold shrink-0"
                              style={{
                                backgroundColor: chipFill,
                                color: shown.onPrimary,
                                borderRadius: `${Math.max(0, radiusStyle - 4)}px`,
                              }}
                            >
                              Read
                            </span>
                          </div>
                        </div>
                      </button>

                      {/* Metadata & Description */}
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between gap-2">
                          <h2 className="font-title text-label-lg sm:text-title-md text-on-surface truncate">
                            {theme.name}
                          </h2>
                          {isCurrent && (
                            <span className="font-mono text-[11px] text-primary font-semibold shrink-0">
                              Wearing
                            </span>
                          )}
                        </div>
                        <div className="hidden sm:flex items-center gap-1.5 text-[12px] text-on-surface-variant">
                          <span className="capitalize">{theme.material}</span>
                          <span aria-hidden="true">·</span>
                          <span className="capitalize">{theme.polarity}</span>
                          <span aria-hidden="true">·</span>
                          <span>{theme.author}</span>
                        </div>
                        <p className="hidden sm:block text-body-sm text-on-surface-variant leading-snug pt-0.5">
                          {theme.description}
                        </p>
                      </div>
                    </div>

                    {/* Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-gutter-sm border-t border-outline-variant">
                      <button
                        type="button"
                        onClick={() => selectTheme(theme.id)}
                        className={`min-h-[44px] sm:min-h-[36px] w-full sm:w-auto px-gutter-md rounded font-label text-label-sm font-semibold whitespace-nowrap ${
                          isCurrent
                            ? 'bg-success-container text-primary border border-primary/50'
                            : 'bg-primary-container text-on-primary-container hover:bg-primary'
                        }`}
                      >
                        {isCurrent ? 'Wearing it' : 'Wear this'}
                      </button>

                      <div className="hidden sm:flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openCustomizerWith(theme, theme.isBuiltIn)}
                          title={theme.isBuiltIn ? 'Customize a copy' : 'Change this theme'}
                          className="inline-flex items-center justify-center w-[34px] h-[34px] rounded bg-surface-container border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            tune
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleCopy('link', theme)}
                          title="Copy a link to it"
                          className="inline-flex items-center justify-center w-[34px] h-[34px] rounded bg-surface-container border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            link
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => saveThemeFile(theme)}
                          title="Export .enzime-theme.json"
                          className="inline-flex items-center justify-center w-[34px] h-[34px] rounded bg-surface-container border border-outline-variant text-on-surface-variant hover:text-primary hover:border-primary"
                        >
                          <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                            download
                          </span>
                        </button>
                        {!theme.isBuiltIn && (
                          <button
                            type="button"
                            onClick={() => deleteCustomTheme(theme.id)}
                            title="Delete this theme"
                            className="inline-flex items-center justify-center w-[34px] h-[34px] rounded bg-surface-container border border-outline-variant text-tertiary hover:border-tertiary"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              delete
                            </span>
                          </button>
                        )}
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ── TAB 2: CUSTOMIZE & BUILD ──────────────────────────────── */}
      {studioTab === 'customize' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          {/* Left Editor Controls (7 cols) */}
          <section className="lg:col-span-7 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-gutter-sm border-b border-outline-variant">
              <div>
                <h2 className="font-title text-title-md text-on-surface">Make your own</h2>
                <p className="text-body-sm text-on-surface-variant">
                  Change colours, finish, corners and type. The app changes as you go.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 text-body-sm text-on-surface cursor-pointer">
                <input
                  type="checkbox"
                  checked={livePreviewEnabled}
                  onChange={(e) => setLivePreviewEnabled(e.target.checked)}
                  className="w-4 h-4 accent-[var(--color-primary)]"
                />
                <span>Try it on the whole app</span>
              </label>
            </div>

            {/* Identity & Polarity */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md">
              <label className="sm:col-span-5 flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Name</span>
                <input
                  type="text"
                  value={draft.name}
                  onChange={(e) => setDraft((p) => ({ ...p, name: e.target.value }))}
                  placeholder="My theme"
                  className="min-h-[40px] px-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm focus:border-primary focus:outline-none"
                />
              </label>
              <label className="sm:col-span-4 flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Made by</span>
                <input
                  type="text"
                  value={draft.author}
                  onChange={(e) => setDraft((p) => ({ ...p, author: e.target.value }))}
                  placeholder="Your name"
                  className="min-h-[40px] px-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm focus:border-primary focus:outline-none"
                />
              </label>
              <div className="sm:col-span-3 flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Light or dark</span>
                <div className="grid grid-cols-2 gap-1 bg-surface-container-lowest border border-outline-variant rounded p-1 min-h-[40px]">
                  {(['dark', 'light'] as const).map((pol) => (
                    <button
                      key={pol}
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, polarity: pol }))}
                      className={`rounded font-label text-label-sm capitalize ${
                        draft.polarity === pol
                          ? 'bg-primary-container text-on-primary-container font-semibold'
                          : 'text-on-surface-variant'
                      }`}
                    >
                      {pol}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Material Treatment Picker */}
            <div className="flex flex-col gap-2">
              <span className="font-label text-label-md text-on-surface font-semibold">
                Material &amp; Surface Engine
              </span>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-gutter-xs">
                {MATERIAL_OPTIONS.map((mat) => {
                  const active = draft.material === mat.id;
                  return (
                    <button
                      key={mat.id}
                      type="button"
                      onClick={() => updateDraftMaterial(mat.id)}
                      className={`p-gutter-sm rounded border text-left transition-colors ${
                        active
                          ? 'bg-secondary-container border-primary text-on-surface'
                          : 'bg-surface-container border-outline-variant text-on-surface-variant hover:text-on-surface'
                      }`}
                    >
                      <span className="block font-label text-label-sm font-semibold text-on-surface">
                        {mat.label}
                      </span>
                      <span className="block text-[11px] text-outline leading-tight mt-0.5">
                        {mat.summary}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Color Palette Editor + WCAG Contrast Readout */}
            <div className="flex flex-col gap-2 pt-gutter-sm border-t border-outline-variant">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-label text-label-md text-on-surface font-semibold">
                  Palette &amp; Readability Contrast
                </span>
                <div className="flex items-center gap-3 font-mono text-[12px] tabular-nums">
                  <span className={textContrast >= 4.5 ? 'text-primary' : 'text-tertiary'}>
                    Text: {textContrast.toFixed(1)}:1 ({textContrast >= 7 ? 'AAA' : textContrast >= 4.5 ? 'AA' : 'Low'})
                  </span>
                  <span className="text-outline">·</span>
                  <span className={buttonContrast >= 4.5 ? 'text-primary' : 'text-tertiary'}>
                    Buttons: {buttonContrast.toFixed(1)}:1 ({buttonContrast >= 4.5 ? 'AA' : 'Low'})
                  </span>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                {COLOR_SLOTS.map((slot) => (
                  <label
                    key={slot.key}
                    className="flex items-center justify-between gap-2 bg-surface-container border border-outline-variant rounded px-gutter-sm py-2"
                  >
                    <div className="min-w-0">
                      <span className="block font-label text-label-sm text-on-surface">
                        {slot.label}
                      </span>
                      <span className="block text-[11px] text-outline truncate">{slot.hint}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <input
                        type="color"
                        value={draft.colors[slot.key]}
                        onChange={(e) => updateDraftColor(slot.key, e.target.value)}
                        aria-label={slot.label}
                        className="w-8 h-8 rounded cursor-pointer border border-outline-variant bg-transparent"
                      />
                      <input
                        type="text"
                        value={draft.colors[slot.key]}
                        onChange={(e) => {
                          if (/^#[0-9a-fA-F]{0,6}$/.test(e.target.value)) {
                            updateDraftColor(slot.key, e.target.value);
                          }
                        }}
                        className="w-[74px] min-h-[32px] px-1.5 rounded bg-surface-container-lowest border border-outline-variant font-mono text-[11px] text-on-surface uppercase"
                      />
                    </div>
                  </label>
                ))}
              </div>
            </div>

            {/* Geometry & Typography Sliders */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md pt-gutter-sm border-t border-outline-variant">
              <label className="flex flex-col gap-1">
                <div className="flex justify-between font-label text-label-sm">
                  <span className="text-on-surface">Corners</span>
                  <span className="font-mono text-primary tabular-nums">{draft.geometry.radiusPx}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={22}
                  step={1}
                  value={draft.geometry.radiusPx}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      geometry: { ...p.geometry, radiusPx: Number(e.target.value) },
                    }))
                  }
                  className="w-full h-2 bg-surface-container-lowest rounded-full appearance-none cursor-pointer"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex justify-between font-label text-label-sm">
                  <span className="text-on-surface">Border</span>
                  <span className="font-mono text-primary tabular-nums">{draft.geometry.borderWidthPx}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={3}
                  step={1}
                  value={draft.geometry.borderWidthPx}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      geometry: { ...p.geometry, borderWidthPx: Number(e.target.value) },
                    }))
                  }
                  className="w-full h-2 bg-surface-container-lowest rounded-full appearance-none cursor-pointer"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex justify-between font-label text-label-sm">
                  <span className="text-on-surface">Glass blur</span>
                  <span className="font-mono text-primary tabular-nums">{draft.geometry.blurPx}px</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={26}
                  step={2}
                  value={draft.geometry.blurPx}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      geometry: { ...p.geometry, blurPx: Number(e.target.value) },
                    }))
                  }
                  className="w-full h-2 bg-surface-container-lowest rounded-full appearance-none cursor-pointer"
                />
              </label>

              <label className="flex flex-col gap-1">
                <div className="flex justify-between font-label text-label-sm">
                  <span className="text-on-surface">Shadow &amp; Depth</span>
                  <span className="font-mono text-primary tabular-nums">{draft.geometry.shadowStrength}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={draft.geometry.shadowStrength}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      geometry: { ...p.geometry, shadowStrength: Number(e.target.value) },
                    }))
                  }
                  className="w-full h-2 bg-surface-container-lowest rounded-full appearance-none cursor-pointer"
                />
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Display &amp; Heading Font</span>
                <select
                  value={draft.typography.displayFont}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      typography: { ...p.typography, displayFont: e.target.value },
                    }))
                  }
                  className="min-h-[38px] px-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
                >
                  {THEME_FONT_CHOICES.map((f) => (
                    <option key={f.id} value={f.cssValue}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">Reading font</span>
                <select
                  value={draft.typography.editorialFont}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      typography: { ...p.typography, editorialFont: e.target.value },
                    }))
                  }
                  className="min-h-[38px] px-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm"
                >
                  {THEME_FONT_CHOICES.map((f) => (
                    <option key={f.id} value={f.cssValue}>
                      {f.label}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            {/* Save Actions */}
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-md border-t border-outline-variant">
              <button
                type="button"
                onClick={() => {
                  setPreviewTheme(null);
                  setStudioTab('gallery');
                }}
                className="min-h-[42px] px-gutter-md rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:text-on-surface font-label text-label-md"
              >
                Cancel
              </button>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => saveThemeFile(draft)}
                  className="min-h-[42px] px-gutter-md rounded bg-secondary-container text-on-secondary-container border border-outline-variant font-label text-label-md"
                >
                  Save draft as file
                </button>
                <button
                  type="button"
                  onClick={handleSaveCustom}
                  className="min-h-[42px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold"
                >
                  Save &amp; Apply Custom Theme
                </button>
              </div>
            </div>
          </section>

          {/* Right Live Specimen Preview (5 cols) */}
          <aside className="lg:col-span-5 lg:sticky lg:top-[72px] flex flex-col gap-gutter-md">
            <div
              className="border p-gutter-xl flex flex-col gap-gutter-md transition-all"
              style={{
                backgroundColor: draft.colors.background,
                color: draft.colors.text,
                borderColor:
                  draft.material === 'brutalist' ? draft.colors.text : draft.colors.outlineVariant,
                borderWidth: `${Math.max(1, draft.geometry.borderWidthPx)}px`,
                borderRadius: `${draft.material === 'brutalist' ? 0 : draft.geometry.radiusPx}px`,
                boxShadow:
                  draft.material === 'brutalist'
                    ? `6px 6px 0px ${draft.colors.text}`
                    : undefined,
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className="text-xs font-semibold"
                  style={{ color: draft.colors.primary, fontFamily: draft.typography.bodyFont }}
                >
                  How it looks · {draft.material}
                </span>
                <span
                  className="text-xs font-mono"
                  style={{ color: draft.colors.outline }}
                >
                  {draft.polarity}
                </span>
              </div>

              <h3
                className="text-xl font-bold leading-tight"
                style={{ fontFamily: draft.typography.displayFont, color: draft.colors.text }}
              >
                {draft.name || 'Unnamed theme'}
              </h3>

              <div
                className="p-4 border flex flex-col gap-2"
                style={{
                  backgroundColor: draft.colors.surfaceLow,
                  borderColor:
                    draft.material === 'brutalist' ? draft.colors.text : draft.colors.outlineVariant,
                  borderRadius: `${draft.material === 'brutalist' ? 0 : Math.max(0, draft.geometry.radiusPx - 2)}px`,
                }}
              >
                <p
                  className="text-sm leading-relaxed"
                  style={{
                    color: draft.colors.textMuted,
                    fontFamily: draft.typography.editorialFont,
                  }}
                >
                  Potable drinking water is{' '}
                  <span
                    className="px-1.5 py-0.5 rounded font-semibold"
                    style={{
                      backgroundColor: draft.colors.primary,
                      color: draft.colors.onPrimary,
                    }}
                  >
                    clinically equivalent
                  </span>{' '}
                  to sterile saline for initial wound irrigation in field care.
                </p>
                <div className="flex flex-wrap items-center gap-2 pt-2">
                  <span
                    className="px-3 py-1.5 text-xs font-semibold"
                    style={{
                      backgroundColor: draft.colors.primary,
                      color: draft.colors.onPrimary,
                      borderRadius: `${draft.material === 'brutalist' ? 0 : Math.max(0, draft.geometry.radiusPx - 4)}px`,
                    }}
                  >
                    Main button
                  </span>
                  <span
                    className="px-3 py-1.5 text-xs font-medium border"
                    style={{
                      backgroundColor: draft.colors.surface,
                      color: draft.colors.secondary,
                      borderColor: draft.colors.outlineVariant,
                      borderRadius: `${draft.material === 'brutalist' ? 0 : Math.max(0, draft.geometry.radiusPx - 4)}px`,
                    }}
                  >
                    Second button
                  </span>
                  <span
                    className="text-xs font-mono"
                    style={{ color: draft.colors.tertiary }}
                  >
                    Note accent
                  </span>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs" style={{ color: draft.colors.outline }}>
                <span>By {draft.author || 'You'}</span>
                <span className="font-mono">{draft.geometry.radiusPx}px radius</span>
              </div>
            </div>
          </aside>
        </div>
      )}

      {/* ── TAB 3: SHARE, EXPORT & IMPORT ─────────────────────────── */}
      {studioTab === 'share' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
          {/* Share & Export Current Theme */}
          <section className="lg:col-span-6 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-md">
            <div>
              <h2 className="font-title text-title-md text-on-surface">
                Share &ldquo;{shareTarget.name}&rdquo;
              </h2>
              <p className="text-body-sm text-on-surface-variant mt-1">
                Save it as a file, or copy a link. Whoever opens the link wears the theme.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
              <button
                type="button"
                onClick={() => handleCopy('link', shareTarget)}
                className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  link
                </span>
                <span>{copiedMode === 'link' ? 'Link copied' : 'Copy link'}</span>
              </button>

              <button
                type="button"
                onClick={() => handleNativeShare(shareTarget)}
                className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md rounded bg-secondary-container text-on-secondary-container border border-outline-variant font-label text-label-md font-semibold"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  ios_share
                </span>
                <span>Share this theme</span>
              </button>

              <button
                type="button"
                onClick={() => saveThemeFile(shareTarget)}
                className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md rounded bg-surface-container text-on-surface border border-outline-variant hover:border-primary font-label text-label-md"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  download
                </span>
                <span>Save as file</span>
              </button>

              <button
                type="button"
                onClick={() => handleCopy('code', shareTarget)}
                className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-md rounded bg-surface-container text-on-surface border border-outline-variant hover:border-primary font-label text-label-md"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  content_copy
                </span>
                <span>{copiedMode === 'code' ? 'Code copied' : 'Copy code'}</span>
              </button>
            </div>

            <div className="flex flex-col gap-1 pt-gutter-xs">
              <span className="font-label text-label-sm text-outline">Share code</span>
              <textarea
                readOnly
                rows={3}
                value={encodeThemeShareCode(shareTarget)}
                onFocus={(e) => e.currentTarget.select()}
                className="w-full p-gutter-sm rounded bg-surface-container-lowest border border-outline-variant font-mono text-[11px] text-on-surface-variant break-all focus:border-primary focus:outline-none"
              />
            </div>
          </section>

          {/* Import Theme */}
          <section className="lg:col-span-6 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-md">
            <div>
              <h2 className="font-title text-title-md text-on-surface">Bring in a theme</h2>
              <p className="text-body-sm text-on-surface-variant mt-1">
                Choose a theme file, or paste a link or share code below.
              </p>
            </div>

            <label className="flex flex-col items-center justify-center gap-1.5 border-2 border-dashed border-outline-variant hover:border-primary rounded-md p-gutter-lg cursor-pointer bg-surface-container-lowest transition-colors text-center">
              <span className="material-symbols-outlined text-primary text-[28px]" aria-hidden="true">
                upload_file
              </span>
              <span className="font-label text-label-md text-on-surface">
                Choose a theme file
              </span>
              <input
                type="file"
                accept=".json,application/json"
                onChange={handleImportFile}
                className="hidden"
              />
            </label>

            <form onSubmit={handleImportSubmit} className="flex flex-col gap-gutter-sm">
              <textarea
                rows={4}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                placeholder="Paste a share code, a link or a theme file's contents"
                className="w-full p-gutter-sm rounded bg-surface-container-lowest border border-outline-variant font-mono text-[12px] text-on-surface focus:border-primary focus:outline-none"
              />
              {importError && (
                <p className="text-body-sm text-tertiary">{importError}</p>
              )}
              <button
                type="submit"
                disabled={!importText.trim()}
                className="min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold disabled:opacity-40"
              >
                Import &amp; Apply Theme
              </button>
            </form>
          </section>
        </div>
      )}
    </div>
  );
};
