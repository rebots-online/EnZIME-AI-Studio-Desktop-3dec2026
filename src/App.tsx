/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';
import { AppShell } from './components/AppShell';
import { EnzimeProvider, useEnzime } from './context/EnzimeContext';
import { DynDonView } from './views/DynDonView';
import { HomeView } from './views/HomeView';
import { LibraryView } from './views/LibraryView';
import { ReaderView } from './views/ReaderView';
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
  const { route } = useEnzime();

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
      return <ResearchView />;
    case 'R03':
      return <ArchiveImportView />;
    case 'R02':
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
