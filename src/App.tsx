/**
 * EnZIME v5 Offline Knowledge Workspace
 * Copyright (C) 2026 Robin L. M. Cheung, MBA. All rights reserved.
 */

import React from 'react';
import { AppShell } from './components/AppShell';
import { EnzimeProvider, useEnzime } from './context/EnzimeContext';
import { DynDonView } from './views/DynDonView';
import { HomeView } from './views/HomeView';
import { LibraryView } from './views/LibraryView';
import { ReaderView } from './views/ReaderView';
import { ThemeStudioView } from './views/ThemeStudioView';
import {
  ArchiveImportView,
  BookmarksView,
  CatalogsView,
  ExcerptBuilderView,
  HelpView,
  NotesView,
  PreferencesView,
  ReadinessView,
  ResearchView,
  SearchView,
  StorageLocationsView,
} from './views/WorkspaceViews';

const ActiveRouteView: React.FC = () => {
  const { route, hydrated, chatbotEnabled } = useEnzime();

  if (!hydrated) {
    return (
      <div className="px-gutter-lg py-section max-w-[1200px] mx-auto flex flex-col items-center justify-center min-h-[70vh] gap-gutter-md text-center">
        <span className="material-symbols-outlined text-primary text-[40px]" aria-hidden="true">
          hub
        </span>
        <h1 className="font-headline text-headline-md text-on-surface tracking-tight">EnZIME</h1>
        <p className="font-mono text-mono-md text-on-surface-variant">
          Mounting offline ZIM vault from IndexedDB...
        </p>
        <p className="font-mono text-mono-sm text-outline pt-gutter-lg">
          Copyright &copy; 2026 Robin L. M. Cheung, MBA. All rights reserved.
        </p>
      </div>
    );
  }

  switch (route) {
    case 'X01':
      return <HomeView />;
    case 'R01':
      return <LibraryView />;
    case 'R05':
      return <ReaderView />;
    case 'D01':
      return <DynDonView />;
    case 'R06':
      return <NotesView />;
    case 'R08':
      return <BookmarksView />;
    case 'R04':
      return <SearchView />;
    case 'O01':
      // The assistant is hidden in this release; its screen is not reachable by any route.
      return chatbotEnabled ? <ResearchView /> : <HomeView />;
    case 'T01':
      return <ThemeStudioView />;
    case 'R03':
      return <ArchiveImportView />;
    case 'R02':
    case 'K01':
      return <CatalogsView />;
    case 'D07':
      return <StorageLocationsView />;
    case 'D08':
      return <ExcerptBuilderView />;
    case 'X02':
      return <ReadinessView />;
    case 'S01':
      return <PreferencesView />;
    case 'S03':
      return <HelpView />;
    default:
      return <HomeView />;
  }
};

export default function App() {
  return (
    <EnzimeProvider>
      <AppShell>
        <ActiveRouteView />
      </AppShell>
    </EnzimeProvider>
  );
}
