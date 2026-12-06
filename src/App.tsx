import { useCallback, useEffect, useState } from 'react';
import { ViewState } from './types';
import { Sidebar } from './components/Sidebar';
import { TopNav } from './components/TopNav';
import {
  DashboardView,
  LoginView,
  CreateAccountView,
  OnboardingView,
  PickupQueueView,
  ShowToVendorView,
  RoutePlannerView,
  EarningsView,
  PerformanceView,
  AssignedOrdersView,
  DeliveryZonesView,
  NotificationsView,
  SupportView,
  ProfileView,
  SettingsView,
  PayoutView,
  GuideView,
} from './views';
import { ToastContainer, ToastMessage, ToastType } from './components/Toast';
import { TutorialProvider } from './components/Tutorials';
import { ChatPanel } from './components/ChatPanel';
import { initForegroundMessaging, showForegroundSystemNotification, syncPushRegistration } from './lib/pushNotifications';
import { getNotificationPreferences } from './lib/endpoints';
import { useAuth } from './lib/auth';
import { Loader2, ShieldAlert } from 'lucide-react';
import { ResetPasswordView } from './views/ResetPasswordView';

const VIEWS = new Set<ViewState>([
  'dashboard',
  'pickup_queue',
  'show_to_vendor',
  'route_planner',
  'earnings',
  'performance',
  'assigned_orders',
  'delivery_zones',
  'notifications',
  'support',
  'profile',
  'payout',
  'settings',
  'guide',
]);

type AuthPage = 'login' | 'create-account';

function getAuthPageFromLocation(): AuthPage {
  const path = window.location.pathname.toLowerCase().replace(/\/+$/, '');
  if (path === '/create-account' || path === '/signup' || path === '/register') {
    return 'create-account';
  }
  const queryView = new URLSearchParams(window.location.search).get('view');
  if (queryView === 'create-account' || queryView === 'signup') {
    return 'create-account';
  }
  return 'login';
}

function getInitialView(): ViewState {
  const queryView = new URLSearchParams(window.location.search).get('view') as ViewState | null;
  if (queryView && VIEWS.has(queryView)) return queryView;
  const storedView = sessionStorage.getItem('meal_direct_view') as ViewState | null;
  return storedView && VIEWS.has(storedView) ? storedView : 'dashboard';
}

export default function App() {
  const { status, logout, profile } = useAuth();
  const [currentView, setCurrentView] = useState<ViewState>(getInitialView);
  const [authPage, setAuthPage] = useState<AuthPage>(getAuthPageFromLocation);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  // A chat push opens /?view=assigned&chat=<batchId>: show that batch's chat straight away.
  const [deepChatBatch, setDeepChatBatch] = useState<string | null>(() =>
    new URLSearchParams(window.location.search).get('chat'),
  );

  useEffect(() => {
    const handlePopState = () => {
      setAuthPage(getAuthPageFromLocation());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigateAuth = useCallback((page: AuthPage) => {
    setAuthPage(page);
    const targetPath = page === 'create-account' ? '/create-account' : '/login';
    if (window.location.pathname !== targetPath) {
      window.history.pushState(null, '', targetPath);
    }
  }, []);

  const showNotification = useCallback((title: string, message: string, type: ToastType = 'info') => {
    const id = Math.random().toString(36).substring(2, 9);
    setToasts((prev) => [...prev, { id, title, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 4000);
  }, []);

  const removeNotification = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  // Logout removes this device's push token; put a fresh one back on every login when the
  // account has push enabled and the browser already granted permission (never prompts).
  useEffect(() => {
    if (status !== 'authenticated') return;
    let alive = true;
    getNotificationPreferences()
      .then((prefs) => (alive ? syncPushRegistration(prefs.pushEnabled) : undefined))
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, [status]);

  // Foreground pushes (tab focused): toast + nudge the notification bell/inbox to refetch.
  useEffect(() => {
    if (status !== 'authenticated') return;
    return initForegroundMessaging((payload) => {
      // Read from either the notification payload or a data-only message, so this keeps
      // working if the backend switches to data-only sends (the fix for web duplicates).
      const data = (payload.data ?? {}) as Record<string, string>;
      const title = payload.notification?.title || data.title || 'Meal Direct';
      const body = payload.notification?.body || data.body || 'You have a new update.';
      showNotification(title, body, 'info');
      void showForegroundSystemNotification(payload).catch(() => undefined);
      window.dispatchEvent(new Event('md:notifications-updated'));
    });
  }, [status, showNotification]);

  const navigate = useCallback((view: ViewState) => {
    sessionStorage.setItem('meal_direct_view', view);
    setCurrentView(view);
  }, []);

  if (status === 'loading') {
    return (
      <div className="flex h-screen w-full items-center justify-center bg-gradient-to-br from-green-50 to-slate-100">
        <Loader2 className="w-10 h-10 animate-spin text-primary-500" />
      </div>
    );
  }

  if (status === 'password_recovery') return <ResetPasswordView />;

  if (status === 'unauthenticated') {
    return (
      <>
        {authPage === 'create-account' ? (
          <CreateAccountView
            showNotification={showNotification}
            onNavigateToLogin={() => navigateAuth('login')}
          />
        ) : (
          <LoginView
            showNotification={showNotification}
            onNavigateToCreateAccount={() => navigateAuth('create-account')}
          />
        )}
        <ToastContainer toasts={toasts} onClose={removeNotification} />
      </>
    );
  }

  if (status === 'onboarding') {
    return (
      <>
        <OnboardingView showNotification={showNotification} />
        <ToastContainer toasts={toasts} onClose={removeNotification} />
      </>
    );
  }

  if (status === 'permission_denied') {
    return (
      <>
        <div className="min-h-screen w-full flex items-center justify-center bg-gradient-to-br from-green-50 to-slate-100 px-4">
          <div className="glass-panel max-w-md w-full rounded-3xl p-8 text-center">
            <div className="w-16 h-16 rounded-full bg-danger/10 text-danger flex items-center justify-center mx-auto mb-4">
              <ShieldAlert className="w-8 h-8" />
            </div>
            <h1 className="font-display text-2xl font-bold text-slate-900">Rider access required</h1>
            <p className="text-slate-500 mt-2">This app is only for Meal Direct rider accounts. Sign in with a rider account or contact operations.</p>
            <button onClick={() => void logout()} className="mt-5 min-h-11 px-5 rounded-xl bg-slate-900 text-white text-sm font-semibold">
              Back to login
            </button>
          </div>
        </div>
        <ToastContainer toasts={toasts} onClose={removeNotification} />
      </>
    );
  }

  const renderView = () => {
    const viewProps = { navigate, showNotification };
    switch (currentView) {
      case 'dashboard':
        return <DashboardView {...viewProps} />;
      case 'pickup_queue':
        return <PickupQueueView {...viewProps} />;
      case 'show_to_vendor':
        return <ShowToVendorView {...viewProps} />;
      case 'route_planner':
        return <RoutePlannerView {...viewProps} />;
      case 'earnings':
        return <EarningsView {...viewProps} />;
      case 'performance':
        return <PerformanceView {...viewProps} />;
      case 'assigned_orders':
        return <AssignedOrdersView {...viewProps} />;
      case 'delivery_zones':
        return <DeliveryZonesView {...viewProps} />;
      case 'notifications':
        return <NotificationsView {...viewProps} />;
      case 'support':
        return <SupportView {...viewProps} />;
      case 'profile':
        return <ProfileView {...viewProps} />;
      case 'payout':
        return <PayoutView {...viewProps} />;
      case 'settings':
        return <SettingsView {...viewProps} />;
      case 'guide':
        return <GuideView {...viewProps} />;
      default:
        return (
          <div className="flex flex-col items-center justify-center h-full gap-4 text-center">
            <div className="w-16 h-16 bg-white/40 rounded-full flex items-center justify-center mb-2">
              <span className="text-2xl">🚧</span>
            </div>
            <div>
              <h3 className="text-xl font-display font-bold text-slate-800">Under Construction</h3>
              <p className="text-slate-500 font-medium mt-1">This section of the premium cockpit is being built.</p>
            </div>
            <button
              onClick={() => navigate('dashboard')}
              className="mt-4 px-6 py-2 bg-primary-600 text-white rounded-full font-medium hover:bg-primary-700 transition-colors"
            >
              Back to Dashboard
            </button>
          </div>
        );
    }
  };

  return (
    // Keyed by rider so a different account on the same device gets its own progress.
    <TutorialProvider key={profile?.id ?? 'rider'} riderId={profile?.id ?? 'rider'} currentView={currentView} navigate={navigate}>
    <div className="flex h-screen w-full relative">
      <ToastContainer toasts={toasts} onClose={removeNotification} />
      <Sidebar
        currentView={currentView}
        setCurrentView={navigate}
        isOpen={isSidebarOpen}
        setIsOpen={setIsSidebarOpen}
      />
      <main className="flex-1 flex flex-col h-full overflow-hidden relative">
        <TopNav
          onOpenSidebar={() => setIsSidebarOpen(true)}
          showNotification={showNotification}
          navigate={navigate}
        />
        <div className="flex-1 overflow-y-auto px-4 pb-6 custom-scrollbar">{renderView()}</div>
      </main>
      {deepChatBatch && (
        <ChatPanel
          batchId={deepChatBatch}
          title="Batch chat"
          onClose={() => {
            const url = new URL(window.location.href);
            url.searchParams.delete('chat');
            window.history.replaceState(null, '', url.pathname + url.search + url.hash);
            setDeepChatBatch(null);
          }}
        />
      )}
    </div>
    </TutorialProvider>
  );
}
