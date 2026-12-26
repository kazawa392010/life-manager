import { createBrowserRouter } from 'react-router-dom';
import { AppLayout } from './components/layout/AppLayout';
import TodayPage from './pages/TodayPage';
import TasksPage from './pages/TasksPage';
import GoalsPage from './pages/GoalsPage';
import MotivationPage from './pages/MotivationPage';
import AssistantPage from './pages/AssistantPage';
import CheckinsPage from './pages/CheckinsPage';
import AnalyticsPage from './pages/AnalyticsPage';
import SettingsPage from './pages/SettingsPage';

export const router = createBrowserRouter([
  {
    path: '/',
    element: <AppLayout />,
    children: [
      { index: true, element: <TodayPage /> },
      { path: 'tasks', element: <TasksPage /> },
      { path: 'goals', element: <GoalsPage /> },
      { path: 'motivation', element: <MotivationPage /> },
      { path: 'assistant', element: <AssistantPage /> },
      { path: 'checkins', element: <CheckinsPage /> },
      { path: 'analytics', element: <AnalyticsPage /> },
      { path: 'settings', element: <SettingsPage /> },
    ],
  },
]);
