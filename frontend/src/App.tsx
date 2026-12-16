import React, { useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from './api/client';
import type { User } from './types';
import { Layout, type NavSection } from './components/Layout';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { ScansPage } from './pages/ScansPage';
import { ScanDetailPage } from './pages/ScanDetailPage';
import { FindingsPage } from './pages/FindingsPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [section, setSection] = useState<NavSection>('dashboard');
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedScanId, setSelectedScanId] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');

  useEffect(() => {
    const init = async () => {
      const token = getStoredToken();
      if (!token) {
        setCheckingAuth(false);
        return;
      }
      try {
        const res = await api.me();
        setUser(res.user);
      } catch {
        setStoredToken(null);
      } finally {
        setCheckingAuth(false);
      }
    };
    init();
  }, []);

  const handleNavigate = (next: NavSection) => {
    setSection(next);
    setSelectedProjectId(null);
    setSelectedScanId(null);
  };

  const handleLogout = async () => {
    await api.logout();
    setUser(null);
    setSection('dashboard');
    setSelectedProjectId(null);
    setSelectedScanId(null);
  };

  if (checkingAuth) {
    return (
      <div className="flex min-h-[100dvh] items-center justify-center bg-[#0A0B0E] text-sm text-zinc-400">
        Initializing Vanguard Security Console...
      </div>
    );
  }

  if (!user) {
    return <AuthPage onAuthenticated={setUser} />;
  }

  const renderContent = () => {
    if (selectedScanId) {
      return (
        <ScanDetailPage
          scanId={selectedScanId}
          onBack={() => setSelectedScanId(null)}
        />
      );
    }

    if (selectedProjectId) {
      return (
        <ProjectDetailPage
          projectId={selectedProjectId}
          onBack={() => setSelectedProjectId(null)}
          onSelectScan={(scanId) => setSelectedScanId(scanId)}
        />
      );
    }

    switch (section) {
      case 'dashboard':
        return (
          <DashboardPage
            onNavigate={handleNavigate}
            onSelectScan={(scanId) => setSelectedScanId(scanId)}
            onSelectProject={(projectId) => setSelectedProjectId(projectId)}
          />
        );
      case 'projects':
        return <ProjectsPage onSelectProject={(projectId) => setSelectedProjectId(projectId)} />;
      case 'scans':
        return <ScansPage onSelectScan={(scanId) => setSelectedScanId(scanId)} />;
      case 'findings':
        return <FindingsPage externalSearch={globalSearch} />;
      case 'reports':
        return <ReportsPage />;
      case 'settings':
        return <SettingsPage user={user} />;
    }
  };

  return (
    <Layout
      user={user}
      activeSection={section}
      onNavigate={handleNavigate}
      globalSearch={globalSearch}
      onGlobalSearchChange={setGlobalSearch}
      onLogout={handleLogout}
    >
      {renderContent()}
    </Layout>
  );
}
