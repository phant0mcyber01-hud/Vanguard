import React, { Suspense, lazy, useEffect, useState } from 'react';
import { api, getStoredToken, setStoredToken } from './api/client';
import type { DesktopUpdateState, LocalScanResult, Project, User } from './types';
import { Layout, type NavSection } from './components/Layout';
import { ToastProvider } from './components/Toast';
import { CommandPalette } from './components/CommandPalette';
import { NewScanModal } from './components/NewScanModal';
import { UpdateBanner } from './components/UpdateBanner';
import { VanguardLogo } from './components/VanguardLogo';
import { LandingAuthPage } from './pages/LandingAuthPage';
import { getInitialLang, type Lang, persistLang } from './i18n/translations';

// Lazy-loaded views for minimal initial bundle weight and snappy startup
const DashboardPage = lazy(() =>
  import('./pages/DashboardPage').then((m) => ({ default: m.DashboardPage })),
);
const WorkspaceStudioPage = lazy(() =>
  import('./pages/WorkspaceStudioPage').then((m) => ({ default: m.WorkspaceStudioPage })),
);
const LiveSandboxPage = lazy(() =>
  import('./pages/LiveSandboxPage').then((m) => ({ default: m.LiveSandboxPage })),
);
const ProjectsPage = lazy(() =>
  import('./pages/ProjectsPage').then((m) => ({ default: m.ProjectsPage })),
);
const ProjectDetailPage = lazy(() =>
  import('./pages/ProjectDetailPage').then((m) => ({ default: m.ProjectDetailPage })),
);
const ScansPage = lazy(() =>
  import('./pages/ScansPage').then((m) => ({ default: m.ScansPage })),
);
const ScanDetailPage = lazy(() =>
  import('./pages/ScanDetailPage').then((m) => ({ default: m.ScanDetailPage })),
);
const FindingsPage = lazy(() =>
  import('./pages/FindingsPage').then((m) => ({ default: m.FindingsPage })),
);
const ReportsPage = lazy(() =>
  import('./pages/ReportsPage').then((m) => ({ default: m.ReportsPage })),
);
const SettingsPage = lazy(() =>
  import('./pages/SettingsPage').then((m) => ({ default: m.SettingsPage })),
);

function VanguardConsole() {
  const isDesktop = Boolean(window.vanguardDesktop?.isDesktop);
  const [user, setUser] = useState<User | null>(null);
  const [checkingAuth, setCheckingAuth] = useState(true);
  const [lang, setLang] = useState<Lang>(getInitialLang);
  const [section, setSection] = useState<NavSection>('dashboard');
  const [navHistory, setNavHistory] = useState<NavSection[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [selectedScanId, setSelectedScanId] = useState<string | null>(null);
  const [reportScanId, setReportScanId] = useState<string | null>(null);
  const [activeWorkspaceScan, setActiveWorkspaceScan] = useState<LocalScanResult | null>(null);
  const [globalSearch, setGlobalSearch] = useState('');
  const [cmdOpen, setCmdOpen] = useState(false);
  const [newScanOpen, setNewScanOpen] = useState(false);
  const [cachedProjects, setCachedProjects] = useState<Project[]>([]);
  const [authUpdateState, setAuthUpdateState] = useState<DesktopUpdateState | null>(null);
  const [authUpdateDismissed, setAuthUpdateDismissed] = useState(false);

  useEffect(() => {
    if (!isDesktop) return;
    window.vanguardDesktop?.getUpdateState?.().then((s) => {
      if (s) setAuthUpdateState(s);
    });
    return window.vanguardDesktop?.onUpdateStatus?.((next) => {
      setAuthUpdateState(next);
      if (next.status === 'available' || next.status === 'downloading') {
        setAuthUpdateDismissed(false);
      }
    });
  }, [isDesktop]);

  const handleLangChange = (next: Lang) => {
    setLang(next);
    persistLang(next);
  };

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
    await api.logout();
    setUser(null);
    setSection('dashboard');
    setNavHistory([]);
    setSelectedProjectId(null);
    setSelectedScanId(null);
    setActiveWorkspaceScan(null);
  };

  if (checkingAuth) {
    return (
      <div className="flex min-h-[100dvh] flex-col items-center justify-center gap-3 bg-[#090A0E] text-sm text-zinc-400">
        <VanguardLogo className="h-10 w-10 animate-pulse" variant="dark" iconOnly />
      </div>
    );
  }

  if (!user) {
    return (
      <>
        <LandingAuthPage
          onAuthenticated={setUser}
          lang={lang}
          onLangChange={handleLangChange}
        />
        {isDesktop ? (
          <UpdateBanner
            update={authUpdateState}
            lang={lang}
            dismissed={authUpdateDismissed}
            onDismiss={() => setAuthUpdateDismissed(true)}
            onInstall={() => {
              window.vanguardDesktop?.installUpdate?.().catch(() => {});
            }}
          />
        ) : null}
      </>
    );
  }

  const renderContent = () => {
    if (selectedScanId) {
      return (
        <ScanDetailPage
          scanId={selectedScanId}
          lang={lang}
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
            initialScanResult={activeWorkspaceScan}
            onOpenScanDetail={(scanId) => setSelectedScanId(scanId)}
          />
        );
      case 'sandbox':
        return <LiveSandboxPage lang={lang} />;
      case 'projects':
        return <ProjectsPage onSelectProject={(projectId) => setSelectedProjectId(projectId)} />;
      case 'scans':
        return (
          <ScansPage
            lang={lang}
            onSelectScan={(scanId) => setSelectedScanId(scanId)}
            onOpenFullReport={(scanId) => {
              setReportScanId(scanId);
              setSelectedScanId(null);
              setSelectedProjectId(null);
              setSection('reports');
            }}
          />
        );
      case 'findings':
        return <FindingsPage lang={lang} externalSearch={globalSearch} />;
      case 'reports':
        return <ReportsPage lang={lang} initialScanId={reportScanId} />;
      case 'settings':
        return <SettingsPage user={user} lang={lang} />;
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
        <Suspense
          fallback={
            <div className="flex h-64 items-center justify-center text-xs text-zinc-500">
              {lang === 'ru' ? 'Загрузка…' : 'Loading…'}
            </div>
          }
        >
          {renderContent()}
        </Suspense>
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
        onScanCompleted={(scanId, wsResult) => {
          setSelectedProjectId(null);
          if (wsResult) {
            setActiveWorkspaceScan(wsResult);
            setSelectedScanId(null);
            setSection('workspace');
          } else {
            setSelectedScanId(scanId);
          }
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
