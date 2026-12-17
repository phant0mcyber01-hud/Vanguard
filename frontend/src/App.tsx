import React, { useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from './api/client';
import type { Project, User } from './types';
import { Layout, type NavSection } from './components/Layout';
import { ToastProvider } from './components/Toast';
import { CommandPalette } from './components/CommandPalette';
import { NewScanModal } from './components/NewScanModal';
import { VanguardLogo } from './components/VanguardLogo';
import { LandingAuthPage } from './pages/LandingAuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { WorkspaceStudioPage } from './pages/WorkspaceStudioPage';
import { LiveSandboxPage } from './pages/LiveSandboxPage';
import { ProjectsPage } from './pages/ProjectsPage';
import { ProjectDetailPage } from './pages/ProjectDetailPage';
import { ScansPage } from './pages/ScansPage';
import { ScanDetailPage } from './pages/ScanDetailPage';
import { FindingsPage } from './pages/FindingsPage';
import { ReportsPage } from './pages/ReportsPage';
import { SettingsPage } from './pages/SettingsPage';
import { getInitialLang, type Lang, persistLang } from './i18n/translations';

const DESKTOP_LOGOUT_FLAG = 'vanguard_desktop_signed_out';

function VanguardConsole() {
  const isDesktop = Boolean(window.vanguardDesktop?.isDesktop);
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [lang, setLang] = useState<Lang>(getInitialLang);
  const [section, setSection] = useState<NavSection>(isDesktop ? 'workspace' : 'dashboard');
  const [navHistory, setNavHistory] = useState<NavSection[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedScanId, setSelectedScanId] = useState<string | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [newScanOpen, setNewScanOpen] = useState(false);
  const [cachedProjects, setCachedProjects] = useState<Project[]>([]);

  const handleLangChange = (next: Lang) => {
    setLang(next);
    persistLang(next);
  };

  useEffect(() => {
    const init = async () => {
      const token = getStoredToken();
      if (!token) {
        if (isDesktop && localStorage.getItem(DESKTOP_LOGOUT_FLAG) !== '1') {
          try {
            const demoResp = await api.demoLogin();
            setStoredToken(demoResp.access_token);
            setUser(demoResp.user);
          } catch {
            // Backend may still be booting; user can retry on Auth screen
          }
        }
        setCheckingAuth(false);
        return;
      }
      try {
        const res = await api.me();
        setUser(res.user);
      } catch {
        setStoredToken(null);
        if (isDesktop && localStorage.getItem(DESKTOP_LOGOUT_FLAG) !== '1') {
          try {
            const demoResp = await api.demoLogin();
            setStoredToken(demoResp.access_token);
            setUser(demoResp.user);
          } catch {
            // Fall through to auth screen
          }
        }
      } finally {
        setCheckingAuth(false);
      }
    };
    init();
  }, [isDesktop]);

  useEffect(() => {
    if (!isDesktop || !window.vanguardDesktop?.onMenuCommand) return;
    return window.vanguardDesktop.onMenuCommand((cmd) => {
      if (cmd === 'open-folder') {
        setSection('workspace');
        setSelectedProjectId(null);
        setSelectedScanId(null);
      } else if (cmd === 'open-sandbox') {
        setSection('sandbox');
        setSelectedProjectId(null);
        setSelectedScanId(null);
      }
    });
  }, [isDesktop]);

  useEffect(() => {
    if (!user) return;
    api.listProjects().then(setCachedProjects).catch(() => {});
  }, [user, section]);

  useEffect(() => {
    if (!user) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCmdOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [user]);

  const handleNavigate = (next: NavSection) => {
    if (next !== section) {
      setNavHistory((prev) => [...prev.slice(-12), section]);
    }
    setSection(next);
    setSelectedProjectId(null);
    setSelectedScanId(null);
  };

  const handleGoBack = () => {
    if (selectedScanId) {
      setSelectedScanId(null);
      return;
    }
    if (selectedProjectId) {
      setSelectedProjectId(null);
      return;
    }
    if (navHistory.length > 0) {
      const prev = navHistory[navHistory.length - 1];
      setNavHistory((h) => h.slice(0, -1));
      setSection(prev);
    }
  };

  const handleLogout = async () => {
    if (isDesktop) {
      localStorage.setItem(DESKTOP_LOGOUT_FLAG, '1');
    }
    await api.logout();
    setUser(null);
    setSection(isDesktop ? 'workspace' : 'dashboard');
    setNavHistory([]);
    setSelectedProjectId(null);
    setSelectedScanId(null);
  };

  if (checkingAuth) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-[#08090C] text-sm text-zinc-400">
        <VanguardLogo className="h-10 w-10 animate-pulse" variant="dark" iconOnly />
        <span className="font-mono text-xs text-zinc-500">Initializing Vanguard Studio…</span>
      </div>
    );
  }

  if (!user) {
    return (
      <LandingAuthPage
        onAuthenticated={(u) => {
          localStorage.removeItem(DESKTOP_LOGOUT_FLAG);
          setUser(u);
        }}
        lang={lang}
        onLangChange={handleLangChange}
      />
    );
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
            lang={lang}
            onNavigate={handleNavigate}
            onSelectScan={(scanId) => setSelectedScanId(scanId)}
            onSelectProject={(projectId) => setSelectedProjectId(projectId)}
            onOpenNewScan={() => setNewScanOpen(true)}
          />
        );
      case 'workspace':
        return (
          <WorkspaceStudioPage
            lang={lang}
            onOpenScanDetail={(scanId) => setSelectedScanId(scanId)}
          />
        );
      case 'sandbox':
        return <LiveSandboxPage lang={lang} />;
      case 'projects':
        return <ProjectsPage onSelectProject={(projectId) => setSelectedProjectId(projectId)} />;
      case 'scans':
        return <ScansPage onSelectScan={(scanId) => setSelectedScanId(scanId)} />;
      case 'findings':
        return <FindingsPage lang={lang} externalSearch={globalSearch} />;
      case 'reports':
        return <ReportsPage />;
      case 'settings':
        return <SettingsPage user={user} />;
    }
  };

  return (
    <>
      <Layout
        user={user}
        lang={lang}
        onLangChange={handleLangChange}
        activeSection={section}
        onNavigate={handleNavigate}
        canGoBack={Boolean(selectedScanId || selectedProjectId || navHistory.length > 0)}
        onGoBack={handleGoBack}
        onOpenNewScan={() => setNewScanOpen(true)}
        onOpenCommandPalette={() => setCmdOpen(true)}
        globalSearch={globalSearch}
        onGlobalSearchChange={setGlobalSearch}
        onLogout={handleLogout}
      >
        {renderContent()}
      </Layout>

      <CommandPalette
        open={cmdOpen}
        onClose={() => setCmdOpen(false)}
        lang={lang}
        onToggleLang={() => handleLangChange(lang === 'ru' ? 'en' : 'ru')}
        onNavigate={handleNavigate}
        onOpenNewScan={() => setNewScanOpen(true)}
        onSelectProject={(pid) => {
          setSection('projects');
          setSelectedScanId(null);
          setSelectedProjectId(pid);
        }}
        projects={cachedProjects}
      />

      <NewScanModal
        open={newScanOpen}
        onClose={() => setNewScanOpen(false)}
        lang={lang}
        onScanCompleted={(scanId) => {
          setSelectedProjectId(null);
          setSelectedScanId(scanId);
        }}
      />
    </>
  );
}

export default function App() {
  return (
    <ToastProvider>
      <VanguardConsole />
    </ToastProvider>
  );
}
