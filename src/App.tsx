import { RouterProvider } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { AuthGate } from './components/layout/AuthGate';
import { router } from './router';

export default function App() {
  return (
    <AppProvider>
      <AuthGate>
        <RouterProvider router={router} />
      </AuthGate>
    </AppProvider>
  );
}
