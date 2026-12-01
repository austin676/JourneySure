import { createBrowserRouter, Navigate, type RouteObject } from 'react-router-dom';
import { DrawnLoader } from '@/components/ui/kit';
import { JourneyIndex, JourneyPage } from '@/features/journey/JourneyPage';
import { PlanPage } from '@/features/plan/PlanPage';
import { ResultsPage } from '@/features/results/ResultsPage';
import { Broken, NotFound } from '@/features/shell/ErrorPages';
import { Shell } from '@/features/shell/Shell';

const routes: RouteObject[] = [
  {
    path: '/',
    element: <Shell />,
    errorElement: <Broken />,
    hydrateFallbackElement: <div className="p-16"><DrawnLoader label="Opening" /></div>,
    children: [
      { index: true, element: <Navigate to="/plan" replace /> },
      { path: 'plan', element: <PlanPage /> },
      { path: 'results', element: <ResultsPage /> },
      { path: 'journey', element: <JourneyIndex /> },
      { path: 'journey/:planId/leg/:legId', element: <JourneyPage /> },
      { path: 'insights', lazy: async () => ({ Component: (await import('@/features/insights/InsightsPage')).InsightsPage }) },
      { path: 'trips', lazy: async () => ({ Component: (await import('@/features/trips/TripsPage')).TripsPage }) },
      { path: 'architecture', lazy: async () => ({ Component: (await import('@/features/architecture/ArchitecturePage')).ArchitecturePage }) },
      { path: '*', element: <NotFound /> },
    ],
  },
];
export const router = createBrowserRouter(routes);
