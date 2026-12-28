import { useState } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useNavigate,
} from 'react-router-dom';
import { ThemeProvider } from './contexts/ThemeContext';
import { FestivalProvider } from './contexts/FestivalContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { ToastProvider } from './contexts/ToastContext';
import { ErrorBoundary } from './components/ErrorBoundary';
import { AppShell } from './components/AppShell';
import {
  hasCompletedOnboarding,
  OnboardingView,
} from './features/onboarding/OnboardingView';
import { LoginView } from './features/auth/LoginView';
import { DashboardView } from './features/dashboard/DashboardView';
import { ConnectionsView } from './features/connections/ConnectionsView';
import { GiftStudioView } from './features/studio/GiftStudioView';
import { GiftsGalleryView } from './features/gifts/GiftsGalleryView';
import { AccountView } from './features/account/AccountView';
import { UsernamePrompt } from './components/UsernamePrompt';
import { KinfettiLogo } from './components/KinfettiLogo';

function AppRoutes() {
  const { profile, loading } = useAuth();
  const navigate = useNavigate();
  const [onboardingDone, setOnboardingDone] = useState<boolean>(() =>
    hasCompletedOnboarding(),
  );

  if (loading) {
    return (
      <div
        className="min-h-screen flex items-center justify-center"
        style={{ backgroundColor: 'var(--bg-canvas)', color: 'var(--text-secondary)' }}
      >
        <KinfettiLogo size="lg" />
      </div>
    );
  }

  // Authenticated users go directly to the dashboard, never repeatedly shown onboarding
  if (!profile) {
    return (
      <Routes>
        <Route
          path="/onboarding"
          element={
            <OnboardingView
              onFinish={() => {
                setOnboardingDone(true);
                navigate('/login', { replace: true });
              }}
            />
          }
        />
        <Route
          path="/login"
          element={
            <LoginView
              onReplayStory={() => {
                navigate('/onboarding');
              }}
            />
          }
        />
        <Route
          path="*"
          element={
            <Navigate to={onboardingDone ? '/login' : '/onboarding'} replace />
          }
        />
      </Routes>
    );
  }

  return (
    <>
    <UsernamePrompt />
    <Routes>
      <Route
        path="/dashboard"
        element={
          <AppShell>
            <DashboardView />
          </AppShell>
        }
      />
      <Route
        path="/connections"
        element={
          <AppShell>
            <ConnectionsView />
          </AppShell>
        }
      />
      <Route
        path="/studio"
        element={
          <AppShell fullBleed>
            <GiftStudioView />
          </AppShell>
        }
      />
      <Route
        path="/account"
        element={
          <AppShell>
            <AccountView />
          </AppShell>
        }
      />
      <Route
        path="/gifts"
        element={
          <AppShell>
            <GiftsGalleryView />
          </AppShell>
        }
      />
      <Route
        path="/onboarding"
        element={
          <OnboardingView
            onFinish={() => navigate('/dashboard', { replace: true })}
          />
        }
      />
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
    </>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <FestivalProvider>
          <ToastProvider>
            <AuthProvider>
              <BrowserRouter>
                <AppRoutes />
              </BrowserRouter>
            </AuthProvider>
          </ToastProvider>
        </FestivalProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}
