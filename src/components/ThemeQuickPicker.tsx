import React, { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useEnzime } from '../context/EnzimeContext';
import { adaptThemePolarity } from '../lib/themes';
import { EnzimeThemeDefinition, ThemeCategoryId } from '../types/enzime';

const CATEGORY_ORDER: Array<{ id: ThemeCategoryId; label: string }> = [
  { id: 'reading', label: 'Reading & Core' },
  { id: 'design', label: 'Design & Material Styles' },
  { id: 'seasonal', label: 'Seasonal & Holiday' },
  { id: 'custom', label: 'My Custom & Imported' },
];

export const ThemeQuickPicker: React.FC<{ compact?: boolean }> = ({ compact = false }) => {
  const { activeTheme, allThemes, preferences, selectTheme, setThemePolarity, navigate } = useEnzime();
  const [open, setOpen] = useState(false);
  const [menuStyle, setMenuStyle] = useState<React.CSSProperties>({});
  const wrapRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  const updatePosition = useCallback(() => {
    const trigger = wrapRef.current;
    if (!trigger) return;
    const rect = trigger.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const gutter = 12;
    const top = Math.min(vh - 140, Math.max(gutter, Math.round(rect.bottom + 8)));
    const maxHeight = Math.max(220, vh - top - gutter);

    if (vw < 640) {
      setMenuStyle({
        position: 'fixed',
        top: `${top}px`,
        left: `${gutter}px`,
        right: `${gutter}px`,
        maxHeight: `${maxHeight}px`,
      });
    } else {
      const width = Math.min(344, vw - gutter * 2);
      const idealLeft = rect.right - width;
      const clampedLeft = Math.max(gutter, Math.min(vw - width - gutter, Math.round(idealLeft)));
      setMenuStyle({
        position: 'fixed',
        top: `${top}px`,
        left: `${clampedLeft}px`,
        width: `${width}px`,
        maxHeight: `${Math.min(Math.round(vh * 0.78), maxHeight)}px`,
      });
    }
  }, []);

  useLayoutEffect(() => {
    if (!open) return;
    updatePosition();
    window.addEventListener('resize', updatePosition);
    window.addEventListener('scroll', updatePosition, true);
    return () => {
      window.removeEventListener('resize', updatePosition);
      window.removeEventListener('scroll', updatePosition, true);
    };
  }, [open, updatePosition]);

  useEffect(() => {
    if (!open) return;
    const onDocClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (wrapRef.current?.contains(target) || menuRef.current?.contains(target)) {
        return;
      }
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDocClick);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDocClick);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const grouped: Array<{ label: string; items: EnzimeThemeDefinition[] }> = CATEGORY_ORDER.map(
    (cat) => ({
      label: cat.label,
      items: allThemes.filter((t) => t.category === cat.id),
    })
  ).filter((g) => g.items.length > 0);

  return (
    <div ref={wrapRef} className="relative shrink-0">
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Choose theme"
        title={`Current theme: ${activeTheme.name} (${activeTheme.polarity})`}
        className={`inline-flex items-center justify-center gap-gutter-xs rounded border font-label text-label-md transition-colors whitespace-nowrap shrink-0 ${
          compact ? 'w-[40px] h-[40px]' : 'min-h-[38px] px-gutter-md'
        } ${
          open
            ? 'bg-secondary-container text-primary border-primary'
            : 'bg-surface-container text-on-surface border-outline-variant hover:border-primary'
        }`}
      >
        <span
          className="w-3.5 h-3.5 rounded-full border border-black/25 shrink-0"
          style={{
            background: `linear-gradient(135deg, ${activeTheme.colors.background} 50%, ${activeTheme.colors.primary} 50%)`,
          }}
          aria-hidden="true"
        />
        {!compact && (
          <>
            <span className="max-w-[126px] truncate">{activeTheme.name}</span>
            <span className="material-symbols-outlined text-[17px] text-on-surface-variant" aria-hidden="true">
              {open ? 'expand_less' : 'expand_more'}
            </span>
          </>
        )}
      </button>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label="Theme selector"
            style={menuStyle}
            className="overflow-y-auto bg-surface-container-low border border-outline-variant rounded-lg shadow-2xl p-gutter-md z-[100] flex flex-col gap-gutter-md"
          >
            <div className="flex flex-col gap-gutter-sm pb-gutter-sm border-b border-outline-variant">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="block font-label text-label-md font-semibold text-on-surface">
                    Instant Themes
                  </span>
                  <span className="block text-[12px] text-on-surface-variant">
                    Applies across all screens immediately
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    navigate('T01');
                  }}
                  className="inline-flex items-center gap-1 min-h-[32px] px-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
                >
                  <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                    palette
                  </span>
                  <span>Customize</span>
                </button>
              </div>

              {/* Instant Light / Dark Mode Toggle */}
              <div
                role="group"
                aria-label="Light or dark appearance"
                className="grid grid-cols-2 gap-1 p-1 rounded bg-surface-container-lowest border border-outline-variant"
              >
                <button
                  type="button"
                  onClick={() => setThemePolarity('light')}
                  aria-pressed={activeTheme.polarity === 'light'}
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[34px] rounded font-label text-label-sm transition-colors whitespace-nowrap ${
                    activeTheme.polarity === 'light'
                      ? 'bg-primary-container text-on-primary-container font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    light_mode
                  </span>
                  <span>Light</span>
                </button>
                <button
                  type="button"
                  onClick={() => setThemePolarity('dark')}
                  aria-pressed={activeTheme.polarity === 'dark'}
                  className={`inline-flex items-center justify-center gap-1.5 min-h-[34px] rounded font-label text-label-sm transition-colors whitespace-nowrap ${
                    activeTheme.polarity === 'dark'
                      ? 'bg-primary-container text-on-primary-container font-semibold'
                      : 'text-on-surface-variant hover:text-on-surface'
                  }`}
                >
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    dark_mode
                  </span>
                  <span>Dark</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-gutter-md">
              {grouped.map((group) => (
                <div key={group.label} className="flex flex-col gap-1.5">
                  <span className="font-label text-[11px] font-semibold text-outline px-1">
                    {group.label}
                  </span>
                  <div className="grid grid-cols-1 gap-1">
                    {group.items.map((theme) => {
                      const isActive = activeTheme.id === theme.id;
                      const displayTheme = adaptThemePolarity(
                        theme,
                        preferences.themePolarityOverride ?? 'auto'
                      );
                      return (
                        <button
                          key={theme.id}
                          type="button"
                          role="menuitemradio"
                          aria-checked={isActive}
                          onClick={() => {
                            selectTheme(theme.id);
                            setOpen(false);
                          }}
                          className={`w-full flex items-center justify-between gap-gutter-sm px-gutter-sm py-2 rounded border text-left transition-colors ${
                            isActive
                              ? 'bg-secondary-container border-primary text-on-surface font-semibold'
                              : 'bg-surface-container border-transparent hover:border-outline-variant text-on-surface-variant hover:text-on-surface'
                          }`}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <span
                              className="w-7 h-7 rounded border border-black/20 shrink-0 flex items-center justify-center text-[10px] font-bold"
                              style={{
                                backgroundColor: displayTheme.colors.background,
                                color: displayTheme.colors.text,
                                borderRadius: displayTheme.material === 'brutalist' ? '0px' : '6px',
                              }}
                            >
                              Aa
                            </span>
                            <div className="min-w-0">
                              <span className="block font-label text-label-md text-on-surface truncate">
                                {theme.name}
                              </span>
                              <span className="block text-[11px] text-outline truncate">
                                {theme.material} · {displayTheme.polarity}
                              </span>
                            </div>
                          </div>

                          <div className="flex items-center gap-1 shrink-0">
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: displayTheme.colors.primary }}
                            />
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: displayTheme.colors.secondary }}
                            />
                            <span
                              className="w-2.5 h-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: displayTheme.colors.tertiary }}
                            />
                            {isActive && (
                              <span className="material-symbols-outlined text-primary text-[16px] ml-1" aria-hidden="true">
                                check
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => {
                setOpen(false);
                navigate('T01');
              }}
              className="w-full min-h-[38px] px-gutter-md rounded bg-surface-container border border-outline-variant hover:border-primary text-on-surface font-label text-label-md flex items-center justify-center gap-gutter-xs shrink-0"
            >
              <span className="material-symbols-outlined text-[17px] text-primary" aria-hidden="true">
                tune
              </span>
              <span>Open Theme Studio (Create, Share &amp; Export)</span>
            </button>
          </div>,
          document.body
        )}
    </div>
  );
};
