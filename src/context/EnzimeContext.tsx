import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import {
  CATALOG_COLLECTIONS,
  INITIAL_ARCHIVES,
  INITIAL_ARTICLES,
  INITIAL_DYNDON_TOPICS,
  INITIAL_NOTES,
  INITIAL_PREFERENCES,
  INITIAL_STORAGE_LOCATIONS,
} from '../data/initialData';
import {
  AnchoredNote,
  CatalogCollection,
  DynDonTopic,
  EnzimePreferences,
  NoteCaptureKind,
  RouteId,
  StorageLocation,
  ZimArchive,
  ZimArticle,
} from '../types/enzime';

interface EnzimeContextValue {
  route: RouteId;
  navigate: (nextRoute: RouteId, opts?: { zimId?: string; articleId?: string; scrollToLocalAi?: boolean }) => void;
  archives: ZimArchive[];
  articles: ZimArticle[];
  notes: AnchoredNote[];
  bookmarkedArticleIds: string[];
  historyArticleIds: string[];
  activeZimId: string;
  activeArticleId: string;
  setActiveZimId: (zimId: string) => void;
  setActiveArticleId: (articleId: string) => void;
  scrollToLocalAiFlag: boolean;
  clearScrollToLocalAiFlag: () => void;

  // Library multi-select stitch
  librarySelectedZims: string[];
  toggleLibrarySelectZim: (zimId: string) => void;
  setLibrarySelectedZims: (zimIds: string[]) => void;

  // DynDon Planner state
  dyndonSourceZims: string[];
  toggleDyndonSourceZim: (zimId: string) => void;
  setDyndonSourceZims: (zimIds: string[]) => void;
  dyndonScope: 'whole' | 'selected';
  setDyndonScope: (scope: 'whole' | 'selected') => void;
  dyndonTopics: DynDonTopic[];
  toggleDyndonTopic: (topicId: string) => void;
  dyndonPlannedTotalGib: number;
  setDyndonPlannedTotalGib: (gib: number) => void;
  applyDynDonPlan: (mode: 'resize' | 'stitch', customName?: string) => string;

  // Archive operations
  deleteArchive: (zimId: string) => void;
  installCatalogArchive: (item: CatalogCollection) => void;
  importLocalArchiveFile: (filename: string, sizeGib: number) => void;
  createExcerptArchive: (title: string, sourceZimId: string, selectedTopics: string[], sizeGib: number) => void;

  // Reader & Notes operations
  toggleBookmark: (articleId: string) => void;
  addOrFocusNote: (params: {
    articleId: string;
    semanticAnchor: string;
    semanticLabel: string;
    kind: NoteCaptureKind;
    htmlContent?: string;
    isAiGenerated?: boolean;
    badges?: string[];
  }) => string;
  updateNoteContent: (noteId: string, updates: Partial<AnchoredNote>) => void;
  deleteNote: (noteId: string) => void;

  // Storage & Preferences
  storageLocations: StorageLocation[];
  setActiveStorageLocation: (id: string) => void;
  preferences: EnzimePreferences;
  updatePreferences: (patch: Partial<EnzimePreferences>) => void;

  // Computed storage stats
  totalZimUsedGib: number;
  aiWeightsGib: number;
  userNotesGib: number;
  scratchBufferGib: number;

  // UI Mobile nav drawer
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const STORAGE_KEY = 'enzime_v5_workspace_state';

const EnzimeContext = createContext<EnzimeContextValue | null>(null);

interface PersistedState {
  archives: ZimArchive[];
  notes: AnchoredNote[];
  bookmarkedArticleIds: string[];
  historyArticleIds: string[];
  activeZimId: string;
  activeArticleId: string;
  dyndonTopics: DynDonTopic[];
  dyndonSourceZims: string[];
  dyndonPlannedTotalGib: number;
  storageLocations: StorageLocation[];
  preferences: EnzimePreferences;
}

function loadPersisted(): Partial<PersistedState> {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    return JSON.parse(raw) as Partial<PersistedState>;
  } catch {
    return {};
  }
}

export const EnzimeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const persisted = useMemo(() => loadPersisted(), []);

  const [route, setRoute] = useState<RouteId>('X01');
  const [archives, setArchives] = useState<ZimArchive[]>(persisted.archives ?? INITIAL_ARCHIVES);
  const [articles] = useState<ZimArticle[]>(INITIAL_ARTICLES);
  const [notes, setNotes] = useState<AnchoredNote[]>(persisted.notes ?? INITIAL_NOTES);
  const [bookmarkedArticleIds, setBookmarkedArticleIds] = useState<string[]>(
    persisted.bookmarkedArticleIds ?? ['field-wound-irrigation', 'pitot-static-icing']
  );
  const [historyArticleIds, setHistoryArticleIds] = useState<string[]>(
    persisted.historyArticleIds ?? ['field-wound-irrigation', 'acute-dehydration-ors', 'pitot-static-icing', 'biosand-water-filtration']
  );
  const [activeZimId, setActiveZimId] = useState<string>(persisted.activeZimId ?? 'en_med_2026-08.zim');
  const [activeArticleId, setActiveArticleId] = useState<string>(persisted.activeArticleId ?? 'field-wound-irrigation');
  const [scrollToLocalAiFlag, setScrollToLocalAiFlag] = useState(false);

  const [librarySelectedZims, setLibrarySelectedZims] = useState<string[]>([]);
  const [dyndonSourceZims, setDyndonSourceZims] = useState<string[]>(
    persisted.dyndonSourceZims ?? ['en_med_2026-08.zim', 'faa_flying_excerpt_2026.zim']
  );
  const [dyndonScope, setDyndonScope] = useState<'whole' | 'selected'>('selected');
  const [dyndonTopics, setDyndonTopics] = useState<DynDonTopic[]>(persisted.dyndonTopics ?? INITIAL_DYNDON_TOPICS);
  const [dyndonPlannedTotalGib, setDyndonPlannedTotalGib] = useState<number>(persisted.dyndonPlannedTotalGib ?? 12.0);
  const [storageLocations, setStorageLocations] = useState<StorageLocation[]>(
    persisted.storageLocations ?? INITIAL_STORAGE_LOCATIONS
  );
  const [preferences, setPreferences] = useState<EnzimePreferences>(persisted.preferences ?? INITIAL_PREFERENCES);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const aiWeightsGib = 4.0;
  const userNotesGib = 2.0;
  const scratchBufferGib = 1.0;

  const totalZimUsedGib = useMemo(
    () => Number(archives.reduce((sum, z) => sum + z.sizeGib, 0).toFixed(1)),
    [archives]
  );

  useEffect(() => {
    try {
      const state: PersistedState = {
        archives,
        notes,
        bookmarkedArticleIds,
        historyArticleIds,
        activeZimId,
        activeArticleId,
        dyndonTopics,
        dyndonSourceZims,
        dyndonPlannedTotalGib,
        storageLocations,
        preferences,
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Ignore storage quota errors
    }
  }, [
    archives,
    notes,
    bookmarkedArticleIds,
    historyArticleIds,
    activeZimId,
    activeArticleId,
    dyndonTopics,
    dyndonSourceZims,
    dyndonPlannedTotalGib,
    storageLocations,
    preferences,
  ]);

  const showToast = (msg: string) => {
    setToastMessage(msg);
  };

  useEffect(() => {
    if (!toastMessage) return;
    const t = setTimeout(() => setToastMessage(null), 3200);
    return () => clearTimeout(t);
  }, [toastMessage]);

  const navigate = (
    nextRoute: RouteId,
    opts?: { zimId?: string; articleId?: string; scrollToLocalAi?: boolean }
  ) => {
    if (opts?.zimId) {
      setActiveZimId(opts.zimId);
      const matchingArticles = articles.filter((a) => a.zimId === opts.zimId);
      if (opts.articleId) {
        setActiveArticleId(opts.articleId);
      } else if (matchingArticles.length > 0 && !matchingArticles.some((a) => a.id === activeArticleId)) {
        setActiveArticleId(matchingArticles[0].id);
      }
      setArchives((prev) =>
        prev.map((a) =>
          a.id === opts.zimId
            ? { ...a, lastOpenedLabel: 'Last opened just now', lastOpenedRank: 0 }
            : { ...a, lastOpenedRank: a.lastOpenedRank + 1 }
        )
      );
    } else if (opts?.articleId) {
      const targetArt = articles.find((a) => a.id === opts.articleId);
      if (targetArt) {
        setActiveZimId(targetArt.zimId);
        setActiveArticleId(targetArt.id);
      }
    }

    if (opts?.articleId) {
      setHistoryArticleIds((prev) => [opts.articleId!, ...prev.filter((id) => id !== opts.articleId)]);
    }

    if (opts?.scrollToLocalAi) {
      setScrollToLocalAiFlag(true);
    }

    setMobileMenuOpen(false);
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };

  const toggleLibrarySelectZim = (zimId: string) => {
    setLibrarySelectedZims((prev) =>
      prev.includes(zimId) ? prev.filter((id) => id !== zimId) : [...prev, zimId]
    );
  };

  const toggleDyndonSourceZim = (zimId: string) => {
    setDyndonSourceZims((prev) =>
      prev.includes(zimId) ? prev.filter((id) => id !== zimId) : [...prev, zimId]
    );
  };

  const toggleDyndonTopic = (topicId: string) => {
    setDyndonTopics((prev) => {
      const next = prev.map((t) => (t.id === topicId ? { ...t, checked: !t.checked } : t));
      const zimSum = next.filter((t) => t.checked).reduce((sum, t) => sum + t.gib, 0);
      setDyndonPlannedTotalGib(Number((zimSum + aiWeightsGib + userNotesGib).toFixed(1)));
      return next;
    });
  };

  const applyDynDonPlan = (mode: 'resize' | 'stitch', customName?: string): string => {
    const plannedZimGib = Math.max(0.5, Number((dyndonPlannedTotalGib - aiWeightsGib - userNotesGib).toFixed(1)));
    const retentionPct = Math.max(10, Math.min(100, Math.round((dyndonPlannedTotalGib / 17.6) * 100)));

    if (mode === 'stitch') {
      const slug = (customName || 'stitched_field_edition_2026')
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '');
      const filename = `${slug || 'stitched_edition'}.zim`;
      const sourceNames = archives
        .filter((a) => dyndonSourceZims.includes(a.id))
        .map((a) => a.shortLabel)
        .join(' + ');

      const newArchive: ZimArchive = {
        id: filename,
        title: customName?.trim() || `Stitched Edition · ${sourceNames || 'Custom Collection'}`,
        shortLabel: 'Stitched',
        filename,
        sizeGib: plannedZimGib,
        originalSizeGib: plannedZimGib,
        articleCount: Math.round(plannedZimGib * 11400),
        language: 'en',
        statusBadge: 'STITCHED',
        description: `Combined offline ZIM stitched via DynDon (${retentionPct}% retention, ${preferences.mediaDetailPolicy}).`,
        lastOpenedLabel: 'Created just now',
        lastOpenedRank: 0,
        retentionPercent: retentionPct,
        checksumSha256: 'e7a41d0f9b2238c4e190ab5742c8f90d113b7e204c81a9d5',
      };
      setArchives((prev) => [newArchive, ...prev.filter((z) => z.id !== filename)]);
      showToast(`Stitched ${filename} (${plannedZimGib.toFixed(1)} GiB) added to Library`);
      return filename;
    }

    // Resize existing selected ZIMs proportionally
    setArchives((prev) => {
      const targets = prev.filter((a) => dyndonSourceZims.includes(a.id));
      if (targets.length === 0) return prev;
      const currentTargetSum = targets.reduce((s, a) => s + a.sizeGib, 0) || 1;
      return prev.map((a) => {
        if (!dyndonSourceZims.includes(a.id)) return a;
        const share = a.sizeGib / currentTargetSum;
        const nextSize = Math.max(0.4, Number((plannedZimGib * share).toFixed(1)));
        return {
          ...a,
          sizeGib: nextSize,
          retentionPercent: retentionPct,
          statusBadge: retentionPct < 100 ? '68% SCALED' : 'VERIFIED',
        };
      });
    });
    showToast(`Applied DynDon budget plan (${plannedZimGib.toFixed(1)} GiB offline editions)`);
    return 'resized';
  };

  const deleteArchive = (zimId: string) => {
    const target = archives.find((a) => a.id === zimId);
    setArchives((prev) => prev.filter((a) => a.id !== zimId));
    setLibrarySelectedZims((prev) => prev.filter((id) => id !== zimId));
    setDyndonSourceZims((prev) => prev.filter((id) => id !== zimId));
    if (target) {
      showToast(`Removed ${target.filename} (freed ${target.sizeGib.toFixed(1)} GiB)`);
    }
  };

  const installCatalogArchive = (item: CatalogCollection) => {
    if (archives.some((a) => a.id === item.filename)) {
      showToast(`${item.filename} is already in your Library`);
      return;
    }
    const added: ZimArchive = {
      id: item.filename,
      title: item.title,
      shortLabel: item.title.split('·')[0].trim(),
      filename: item.filename,
      sizeGib: item.sizeGib,
      originalSizeGib: item.sizeGib,
      articleCount: item.articleCount,
      language: item.language,
      statusBadge: 'VERIFIED',
      description: item.description,
      lastOpenedLabel: 'Installed just now',
      lastOpenedRank: 0,
      retentionPercent: 100,
      checksumSha256: '91ab23c84e10f76d3b2081c45a9e12d78c340b19e7a2c501',
    };
    setArchives((prev) => [added, ...prev]);
    showToast(`Added ${item.filename} (${item.sizeGib.toFixed(1)} GiB) to Library`);
  };

  const importLocalArchiveFile = (filename: string, sizeGib: number) => {
    const cleanName = filename.endsWith('.zim') ? filename : `${filename}.zim`;
    const added: ZimArchive = {
      id: cleanName,
      title: cleanName.replace(/\.zim$/, '').replace(/[_-]+/g, ' '),
      shortLabel: cleanName.slice(0, 12),
      filename: cleanName,
      sizeGib: Number(sizeGib.toFixed(1)),
      originalSizeGib: Number(sizeGib.toFixed(1)),
      articleCount: Math.max(400, Math.round(sizeGib * 8500)),
      language: 'en',
      statusBadge: 'VERIFIED',
      description: 'Imported local ZIM archive verified via SHA-256 index header check.',
      lastOpenedLabel: 'Imported just now',
      lastOpenedRank: 0,
      retentionPercent: 100,
      checksumSha256: 'f31288a904e172c5d83b19a0e4471c229a08b5e3d1f0772a',
    };
    setArchives((prev) => [added, ...prev.filter((z) => z.id !== cleanName)]);
    showToast(`Imported & verified ${cleanName}`);
  };

  const createExcerptArchive = (
    title: string,
    sourceZimId: string,
    selectedTopics: string[],
    sizeGib: number
  ) => {
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_+|_+$/g, '');
    const filename = `${slug || 'topic_excerpt'}.zim`;
    const added: ZimArchive = {
      id: filename,
      title: title.trim() || 'Custom Topic Excerpt',
      shortLabel: 'Excerpt',
      filename,
      sizeGib: Number(sizeGib.toFixed(1)),
      originalSizeGib: Number(sizeGib.toFixed(1)),
      articleCount: Math.max(250, selectedTopics.length * 480),
      language: 'en',
      statusBadge: 'CUSTOM EXCERPT',
      description: `Standalone topic excerpt built from ${sourceZimId} (${selectedTopics.length} topics).`,
      lastOpenedLabel: 'Built just now',
      lastOpenedRank: 0,
      retentionPercent: 100,
      checksumSha256: '7c4e129b8a3104f6e52d90b3a7c812f490e1d3b5a7c90821',
    };
    setArchives((prev) => [added, ...prev.filter((z) => z.id !== filename)]);
    showToast(`Created excerpt ${filename} (${sizeGib.toFixed(1)} GiB)`);
  };

  const toggleBookmark = (articleId: string) => {
    setBookmarkedArticleIds((prev) => {
      const exists = prev.includes(articleId);
      const next = exists ? prev.filter((id) => id !== articleId) : [articleId, ...prev];
      showToast(exists ? 'Removed article bookmark' : 'Saved article to Bookmarks');
      return next;
    });
  };

  const addOrFocusNote = (params: {
    articleId: string;
    semanticAnchor: string;
    semanticLabel: string;
    kind: NoteCaptureKind;
    htmlContent?: string;
    isAiGenerated?: boolean;
    badges?: string[];
  }): string => {
    const existing = notes.find(
      (n) =>
        n.articleId === params.articleId &&
        n.semanticAnchor === params.semanticAnchor &&
        Boolean(n.isAiGenerated) === Boolean(params.isAiGenerated)
    );
    if (existing && !params.isAiGenerated) {
      return existing.id;
    }

    const article = articles.find((a) => a.id === params.articleId) ?? articles[0];
    const badgeLabel =
      params.kind === 'type'
        ? 'Text'
        : params.kind === 'draw'
        ? 'Sketch'
        : params.kind === 'voice'
        ? 'Voice 0:12'
        : params.kind === 'video'
        ? 'Clip'
        : params.kind === 'snap'
        ? 'Photo'
        : 'Image';

    const newNote: AnchoredNote = {
      id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      zimId: article.zimId,
      articleId: article.id,
      articleTitle: article.title,
      semanticAnchor: params.semanticAnchor,
      semanticLabel: params.semanticLabel,
      badges: params.badges ?? [badgeLabel],
      kind: params.kind,
      isAiGenerated: params.isAiGenerated,
      htmlContent:
        params.htmlContent ??
        (params.kind === 'draw'
          ? 'Inline field diagram annotation sketched on passage.'
          : params.kind === 'voice'
          ? 'Voice memo transcription: verified field protocol steps.'
          : 'New note anchored to this passage...'),
      voiceDuration: params.kind === 'voice' ? '0:12' : undefined,
      updatedAt: 'Just now',
    };
    setNotes((prev) => [newNote, ...prev]);
    return newNote.id;
  };

  const updateNoteContent = (noteId: string, updates: Partial<AnchoredNote>) => {
    setNotes((prev) =>
      prev.map((n) => (n.id === noteId ? { ...n, ...updates, updatedAt: 'Just now' } : n))
    );
  };

  const deleteNote = (noteId: string) => {
    setNotes((prev) => prev.filter((n) => n.id !== noteId));
    showToast('Removed anchored note');
  };

  const setActiveStorageLocation = (id: string) => {
    setStorageLocations((prev) => prev.map((loc) => ({ ...loc, isActive: loc.id === id })));
    const target = storageLocations.find((l) => l.id === id);
    if (target) showToast(`Active archive volume switched to ${target.name}`);
  };

  const updatePreferences = (patch: Partial<EnzimePreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  };

  return (
    <EnzimeContext.Provider
      value={{
        route,
        navigate,
        archives,
        articles,
        notes,
        bookmarkedArticleIds,
        historyArticleIds,
        activeZimId,
        activeArticleId,
        setActiveZimId,
        setActiveArticleId,
        scrollToLocalAiFlag,
        clearScrollToLocalAiFlag: () => setScrollToLocalAiFlag(false),
        librarySelectedZims,
        toggleLibrarySelectZim,
        setLibrarySelectedZims,
        dyndonSourceZims,
        toggleDyndonSourceZim,
        setDyndonSourceZims,
        dyndonScope,
        setDyndonScope,
        dyndonTopics,
        toggleDyndonTopic,
        dyndonPlannedTotalGib,
        setDyndonPlannedTotalGib,
        applyDynDonPlan,
        deleteArchive,
        installCatalogArchive,
        importLocalArchiveFile,
        createExcerptArchive,
        toggleBookmark,
        addOrFocusNote,
        updateNoteContent,
        deleteNote,
        storageLocations,
        setActiveStorageLocation,
        preferences,
        updatePreferences,
        totalZimUsedGib,
        aiWeightsGib,
        userNotesGib,
        scratchBufferGib,
        mobileMenuOpen,
        setMobileMenuOpen,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </EnzimeContext.Provider>
  );
};

export function useEnzime() {
  const ctx = useContext(EnzimeContext);
  if (!ctx) throw new Error('useEnzime must be used inside EnzimeProvider');
  return ctx;
}

export { CATALOG_COLLECTIONS };
