import type { RouteObject } from 'react-router-dom';
import { LoginPage } from '@/features/auth/LoginPage';
import { RegisterPage } from '@/features/auth/RegisterPage';
import { CatalogGamePage } from '@/features/collection/CatalogGamePage';
import { CollectionPage } from '@/features/collection/CollectionPage';
import { GameDetailPage } from '@/features/collection/GameDetailPage';
import { DashboardPage } from '@/features/dashboard/DashboardPage';
import { JournalPage } from '@/features/journal/JournalPage';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { AppLayout } from './layout/AppLayout';
import { NotFoundPage } from './NotFoundPage';
import { PublicOnly } from './PublicOnly';
import { RequireSession } from './RequireSession';

export const routes: RouteObject[] = [
  {
    element: <PublicOnly />,
    children: [
      { path: 'login', element: <LoginPage /> },
      { path: 'register', element: <RegisterPage /> },
    ],
  },
  {
    path: '/',
    element: <RequireSession />,
    children: [
      {
        element: <AppLayout />,
        children: [
          { index: true, element: <DashboardPage /> },
          { path: 'journal', element: <JournalPage /> },
          { path: 'collection', element: <CollectionPage /> },
          { path: 'collection/catalog/:igdbId', element: <CatalogGamePage /> },
          { path: 'collection/:gameId', element: <GameDetailPage /> },
          { path: 'profile', element: <ProfilePage /> },
          { path: '*', element: <NotFoundPage /> },
        ],
      },
    ],
  },
];
