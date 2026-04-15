import { useState } from 'react';
import { Toaster } from 'react-hot-toast';
import styles from './App.module.css';
import { AuthProvider, useAuth } from './hooks/useAuth';
import Navbar from './components/Navbar/Navbar';
import DataSourcesPage from './pages/DataSourcesPage/DataSourcesPage';
import SemanticLayerPage from './pages/SemanticLayerPage/SemanticLayerPage';
import ChatPage from './pages/ChatPage/ChatPage';
import LoginPage from './pages/LoginPage/LoginPage';
import RegisterPage from './pages/RegisterPage/RegisterPage';
import SettingsPage from './pages/SettingsPage/SettingsPage';
import ChartsPage from './pages/ChartsPage/ChartsPage';
import AdvancedSettingsPage from './pages/AdvancedSettingsPage/AdvancedSettingsPage';
import { SettingsProvider } from './contexts/SettingsContext';
import { WorkspaceContext } from './contexts/WorkspaceContext';
import LandingPage from './pages/LandingPage/LandingPage';
import type { SavedConnection } from './types/datasource';

// Placeholder for pages not yet built
function ComingSoon({ name }: { name: string }) {
  return (
    <div className={styles.comingSoon}>
      <div className={styles.comingSoonIcon}>🚧</div>
      <h2>{name}</h2>
      <p>Trang này đang được phát triển…</p>
    </div>
  );
}

const PAGE_MAP: Record<string, (ds: SavedConnection | null, onSelectDs?: any) => React.ReactNode> = {
  datasources: (_, onSelect) => <DataSourcesPage onSelectDs={onSelect} />,
  chat: () => <ChatPage />, // Wait, ChatPage might not take datasource_id as prop but use it from context or we need to pass it.
  semantic: () => <SemanticLayerPage />, 
  charts: () => <ChartsPage />,
  advanced: () => <AdvancedSettingsPage />,
  history: () => <ComingSoon name="Lịch sử truy vấn" />,
  account: () => <ComingSoon name="Tài khoản" />,
  settings: () => <SettingsPage />,
};

function MainLayout() {
  const [selectedDs, setSelectedDs] = useState<SavedConnection | null>(null);
  const [activePage, setActivePage] = useState<string>('chat'); // Default to chat as per feedback

  const handleSelectDs = (ds: SavedConnection) => {
    setSelectedDs(ds);
    setActivePage('chat');
  };

  const handleExit = () => {
    setSelectedDs(null);
    setActivePage('datasources');
  };

  // Decide which page to show
  const isGlobalPage = activePage === 'settings' || activePage === 'account';
  const displayPage = isGlobalPage ? activePage : (selectedDs ? activePage : 'datasources');

  return (
    <div className={styles.appShell}>
      <Navbar 
        activePage={displayPage} 
        onPageChange={setActivePage} 
        selectedDs={selectedDs}
        onExit={handleExit}
      />
      <WorkspaceContext.Provider value={{ selectedDs, setSelectedDs }}>
        <div className={styles.body}>
          <main className={styles.main}>
            {isGlobalPage 
              ? (PAGE_MAP[activePage]?.(selectedDs) ?? <ComingSoon name={activePage} />)
              : selectedDs 
                ? (PAGE_MAP[activePage]?.(selectedDs) ?? <ComingSoon name={activePage} />)
                : <DataSourcesPage onSelectDs={handleSelectDs} />
            }
          </main>
          <Toaster position="top-right" toastOptions={{
            style: { fontSize: 15, borderRadius: 8, background: '#1e293b', color: '#fff' },
            success: { style: { background: '#10B981', color: '#fff' } },
            error: { style: { background: '#EF4444', color: '#fff' } },
          }} />
        </div>
      </WorkspaceContext.Provider>
    </div>
  );
}

type AuthView = 'landing' | 'login' | 'register';

function AuthGate({ children }: { children: React.ReactNode }) {
  const { isAuthenticated, isLoading } = useAuth();
  const [authView, setAuthView] = useState<AuthView>('landing');

  if (isLoading) {
    return (
      <div className={styles.loadingScreen}>
        <div className={styles.loadingSpinner} />
      </div>
    );
  }

  if (!isAuthenticated) {
    if (authView === 'landing') {
      return <LandingPage onGetStarted={() => setAuthView('login')} />;
    }
    
    return authView === 'login'
      ? <LoginPage onGoToRegister={() => setAuthView('register')} />
      : <RegisterPage onGoToLogin={() => setAuthView('login')} />;
  }

  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <SettingsProvider>
        <AuthGate>
          <MainLayout />
        </AuthGate>
      </SettingsProvider>
    </AuthProvider>
  );
}
