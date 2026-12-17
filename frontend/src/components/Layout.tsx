import React, { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  ArrowLeft,
  BarChart3,
  Code2,
  Command,
  FolderCode,
  FolderGit2,
  LayoutDashboard,
  LogOut,
  Menu,
  Minus,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Radar,
  Search,
  Settings,
  ShieldAlert,
  Square,
  X,
} from 'lucide-react';
import type { DesktopUpdateState, User } from '../types';
import { VanguardLogo } from './VanguardLogo';
import { UpdateBanner } from './UpdateBanner';
import { type Lang, translations } from '../i18n/translations';

export type NavSection =
  | 'dashboard'
  | 'workspace'
  | 'sandbox'
  | 'findings'
  | 'projects'
  | 'scans'
  | 'reports'
  | 'settings';

interface LayoutProps {
  user: User;
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  canGoBack?: boolean;
  onGoBack?: () => void;
  onOpenNewScan: () => void;
  onOpenCommandPalette: () => void;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

export const Layout: React.FC<LayoutProps> = ({
  user,
  lang,
  onLangChange,
  activeSection,
  onNavigate,
  canGoBack,
  onGoBack,
  onOpenNewScan,
  onOpenCommandPalette,
  globalSearch,
  onGlobalSearchChange,
  onLogout,
  children,
}) => {
  const t = translations[lang];
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [updateState, setUpdateState] = useState<DesktopUpdateState | null>(null);
  const [updateDismissed, setUpdateDismissed] = useState(false);
  const isElectron = Boolean(window.vanguardDesktop?.isDesktop);
  const isMacDesktop = isElectron && window.vanguardDesktop?.platform === 'darwin';

  useEffect(() => {
    if (!isElectron) return;
    window.vanguardDesktop?.getUpdateState?.().then((s) => {
      if (s) setUpdateState(s);
    });
    return window.vanguardDesktop?.onUpdateStatus?.((next) => {
      setUpdateState(next);
      if (next.status === 'available' || next.status === 'downloading') {
        setUpdateDismissed(false);
      }
    });
  }, [isElectron]);

  const handleInstallUpdate = () => {
    setUpdateDismissed(false);
    window.vanguardDesktop?.installUpdate?.();
  };

  const initials = (user.full_name || user.email)
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const sectionLabels: Record<NavSection, string> =
    lang === 'ru'
      ? {
          dashboard: 'Обзор и аналитика',
          workspace: 'Редактор и сканер',
          sandbox: 'Проверка фрагмента кода',
          findings: 'Уязвимости',
          projects: 'Проекты и репозитории',
          scans: 'История проверок',
          reports: 'Отчёты',
          settings: 'Настройки',
        }
      : {
          dashboard: 'Overview & Analytics',
          workspace: 'Code Explorer & Scanner',
          sandbox: 'Snippet Auditor',
          findings: 'Vulnerabilities',
          projects: 'Projects & Repositories',
          scans: 'Scan History',
          reports: 'Reports',
          settings: 'Settings',
        };

  const editorItems: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: sectionLabels.dashboard, icon: LayoutDashboard },
    { id: 'workspace', label: sectionLabels.workspace, icon: FolderCode },
    { id: 'sandbox', label: sectionLabels.sandbox, icon: Code2 },
  ];

  const auditItems: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'findings', label: sectionLabels.findings, icon: ShieldAlert },
    { id: 'projects', label: sectionLabels.projects, icon: FolderGit2 },
    { id: 'scans', label: sectionLabels.scans, icon: Radar },
    { id: 'reports', label: sectionLabels.reports, icon: BarChart3 },
  ];

  const renderSidebarContent = (closeMobile = false) => {
    const isRail = collapsed && !closeMobile;

    const renderBtn = (item: {
      id: NavSection;
      label: string;
      icon: React.ComponentType<{ className?: string }>;
    }) => {
      const Icon = item.icon;
      const active = activeSection === item.id;
      return (
        <button
          key={item.id}
          type="button"
          onClick={() => {
            onNavigate(item.id);
            if (closeMobile) setMobileOpen(false);
          }}
          title={item.label}
          className={`relative flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition ${
            active
              ? 'bg-[#181C26] text-white'
              : 'text-zinc-400 hover:bg-[#13161E] hover:text-zinc-100'
          } ${isRail ? 'justify-center px-0' : ''}`}
        >
          {active ? (
            <span
              className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-[#F05032]"
              aria-hidden="true"
            />
          ) : null}
          <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-[#F05032]' : ''}`} />
          {!isRail ? <span className="truncate">{item.label}</span> : null}
        </button>
      );
    };

    return (
      <div className="flex h-full flex-col justify-between select-none">
        <div>
          {/* Brand Header */}
          <div
            className={`flex items-center border-b border-[#1D212B] px-3 py-2.5 ${
              isRail ? 'justify-center' : 'justify-between'
            }`}
          >
            {isRail ? (
              <VanguardLogo className="h-5 w-5" variant="dark" iconOnly />
            ) : (
              <VanguardLogo className="h-5 w-auto" variant="dark" />
            )}

            {!closeMobile ? (
              <button
                type="button"
                onClick={() => setCollapsed((c) => !c)}
                aria-label={isRail ? 'Expand sidebar' : 'Collapse sidebar'}
                className={`rounded p-1 text-zinc-500 transition hover:bg-[#161922] hover:text-zinc-200 ${
                  isRail ? 'hidden' : ''
                }`}
              >
                <PanelLeftClose className="h-3.5 w-3.5" />
              </button>
            ) : null}
          </div>

          {isRail && !closeMobile ? (
            <div className="flex justify-center pt-2">
              <button
                type="button"
                onClick={() => setCollapsed(false)}
                aria-label="Expand sidebar"
                className="rounded p-1.5 text-zinc-500 hover:bg-[#161922] hover:text-zinc-200"
              >
                <PanelLeftOpen className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {/* Primary New Audit CTA */}
          <div className="px-2.5 pt-3 pb-1">
            <button
              type="button"
              onClick={() => {
                onOpenNewScan();
                if (closeMobile) setMobileOpen(false);
              }}
              title={lang === 'ru' ? 'Новый аудит' : 'New Audit'}
              className={`flex w-full items-center justify-center gap-2 rounded-lg bg-[#F05032] px-3 py-2 text-xs font-semibold text-white shadow-sm shadow-[#F05032]/20 transition hover:bg-[#DC4225] ${
                isRail ? 'px-0' : ''
              }`}
            >
              <Plus className="h-3.5 w-3.5 shrink-0" />
              {!isRail ? (
                <span>{lang === 'ru' ? 'Новый аудит' : 'New Audit'}</span>
              ) : null}
            </button>
          </div>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-2 py-3" aria-label="Primary">
          <div className="space-y-0.5">
            {!isRail ? (
              <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                {lang === 'ru' ? 'Рабочая среда' : 'Workspace'}
              </p>
            ) : null}
            {editorItems.map(renderBtn)}
          </div>

          <div className="space-y-0.5">
            {!isRail ? (
              <p className="px-2.5 pb-1 text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                {lang === 'ru' ? 'Аудит и отчёты' : 'Results & Reports'}
              </p>
            ) : null}
            {auditItems.map(renderBtn)}
          </div>
        </nav>

        {/* Bottom Dock */}
        <div className="border-t border-[#1D212B] p-2 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              onNavigate('settings');
              if (closeMobile) setMobileOpen(false);
            }}
            title={sectionLabels.settings}
            className={`relative flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] font-medium transition ${
              activeSection === 'settings'
                ? 'bg-[#181C26] text-white'
                : 'text-zinc-400 hover:bg-[#13161E] hover:text-zinc-100'
            } ${isRail ? 'justify-center px-0' : ''}`}
          >
            {activeSection === 'settings' ? (
              <span
                className="absolute left-0 top-1.5 bottom-1.5 w-[2.5px] rounded-r bg-[#F05032]"
                aria-hidden="true"
              />
            ) : null}
            <Settings className="h-4 w-4 shrink-0" />
            {!isRail ? <span>{sectionLabels.settings}</span> : null}
          </button>

          <button
            type="button"
            onClick={onLogout}
            title={t.nav.signOut}
            className={`flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-[13px] text-zinc-400 transition hover:bg-red-500/10 hover:text-red-400 ${
              isRail ? 'justify-center px-0' : ''
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0 text-[#F05032]" />
            {!isRail ? <span>{t.nav.signOut}</span> : null}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#090A0E] text-[#F4F4F5]">
      {/* VS Code Style Top Titlebar */}
      <header
        className={`app-drag flex h-10 shrink-0 items-center justify-between border-b border-[#1D212B] bg-[#0C0E13] pr-3 select-none ${
          isMacDesktop ? 'pl-20' : 'pl-3'
        }`}
      >
        <div className="app-no-drag flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-md border border-[#1D212B] bg-[#12151D] p-1 text-zinc-300 lg:hidden"
          >
            <Menu className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            disabled={!canGoBack}
            onClick={onGoBack}
            aria-label={lang === 'ru' ? 'Назад' : 'Back'}
            className="hidden rounded p-1 text-zinc-400 transition hover:bg-[#171A23] hover:text-zinc-100 disabled:opacity-30 sm:inline-flex"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
          </button>

          <span className="hidden text-xs font-medium text-zinc-400 md:inline-block">
            Vanguard Studio <span className="mx-1 text-zinc-600">/</span>{' '}
            <span className="text-zinc-200">{sectionLabels[activeSection]}</span>
          </span>
        </div>

        {/* Center Command / Quick Search Bar (VS Code Command Center style) */}
        <div className="app-no-drag mx-2 flex max-w-md flex-1 items-center">
          <div className="relative flex-1">
            <Search
              className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
              aria-hidden="true"
            />
            <input
              type="search"
              value={globalSearch}
              onChange={(e) => {
                onGlobalSearchChange(e.target.value);
                if (activeSection !== 'findings' && e.target.value.trim().length > 1) {
                  onNavigate('findings');
                }
              }}
              placeholder={t.searchPlaceholder}
              aria-label={t.searchPlaceholder}
              className="h-7 w-full rounded-md border border-[#1E222D] bg-[#08090C] pl-8 pr-16 py-0 text-xs text-zinc-200 placeholder:text-zinc-500"
            />
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Open command palette"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-0.5 rounded border border-[#242936] bg-[#13161F] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 hover:text-white"
            >
              <Command className="h-2.5 w-2.5" />
              <span>K</span>
            </button>
          </div>
        </div>

        {/* Right Controls: Language + Profile + Native Window Controls */}
        <div className="app-no-drag flex items-center gap-2">
          <div className="inline-flex rounded-md border border-[#1E222D] bg-[#11131A] p-0.5 font-mono text-[10px] font-semibold">
            <button
              type="button"
              onClick={() => onLangChange('ru')}
              className={`rounded px-1.5 py-0.5 transition ${
                lang === 'ru' ? 'bg-[#1D2230] text-white' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              RU
            </button>
            <button
              type="button"
              onClick={() => onLangChange('en')}
              className={`rounded px-1.5 py-0.5 transition ${
                lang === 'en' ? 'bg-[#1D2230] text-white' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              EN
            </button>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('settings')}
            className="flex items-center gap-1.5 rounded-md border border-[#1E222D] bg-[#11131A] px-2 py-0.5 transition hover:border-zinc-600"
            title={user.email}
          >
            <span className="flex h-4 w-4 items-center justify-center rounded bg-[#F05032] font-mono text-[9px] font-bold text-white">
              {initials || 'VG'}
            </span>
            <span className="hidden max-w-[120px] truncate text-[11px] font-medium text-zinc-200 sm:inline-block">
              {user.full_name || user.email.split('@')[0]}
            </span>
          </button>

          {isElectron && !isMacDesktop ? (
            <div className="ml-1 flex items-center border-l border-[#1D212B] pl-1">
              <button
                type="button"
                onClick={() => window.vanguardDesktop?.minimize()}
                aria-label="Minimize window"
                className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <Minus className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => window.vanguardDesktop?.toggleMaximize()}
                aria-label="Maximize window"
                className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <Square className="h-2.5 w-2.5" />
              </button>
              <button
                type="button"
                onClick={() => window.vanguardDesktop?.close()}
                aria-label="Close window"
                className="rounded p-1.5 text-zinc-400 hover:bg-[#F05032] hover:text-white"
              >
                <X className="h-3 w-3" />
              </button>
            </div>
          ) : null}
        </div>
      </header>

      {/* Main Body */}
      <div className="vg-ambient-shell flex min-h-0 flex-1">
        <aside
          className={`hidden shrink-0 border-r border-[#1D212B] bg-[#0C0E13] transition-[width] duration-200 lg:block ${
            collapsed ? 'w-14' : 'w-56'
          }`}
        >
          {renderSidebarContent(false)}
        </aside>

        {mobileOpen ? (
          <div className="fixed inset-0 z-50 flex lg:hidden">
            <div className="w-60 border-r border-[#1D212B] bg-[#0C0E13] shadow-2xl">
              {renderSidebarContent(true)}
            </div>
            <div
              className="flex-1 bg-black/65 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
            />
          </div>
        ) : null}

        <main className="min-w-0 flex-1 overflow-y-auto px-4 py-4 lg:px-6">
          <div className="mx-auto max-w-[1440px]">{children}</div>
        </main>
      </div>

      {/* VS Code Bottom Status Bar (Clean, Actionable, Zero Tech-Stack Boasting) */}
      <footer className="flex h-6 shrink-0 items-center justify-between border-t border-[#1D212B] bg-[#0C0E13] pr-3 font-mono text-[11px] text-zinc-400 select-none">
        <div className="flex h-full items-center gap-3">
          <button
            type="button"
            onClick={onOpenNewScan}
            className="flex h-full items-center gap-1.5 bg-[#F05032] px-2.5 font-sans text-[11px] font-semibold text-white transition hover:bg-[#DC4225]"
          >
            <Plus className="h-3 w-3" />
            <span>{lang === 'ru' ? 'Проверить проект' : 'Audit Project'}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('workspace')}
            className="hidden items-center gap-1.5 text-zinc-400 hover:text-zinc-100 sm:inline-flex"
          >
            <FolderCode className="h-3 w-3 text-[#F05032]" />
            <span>{sectionLabels[activeSection]}</span>
          </button>
        </div>

        <div className="flex items-center gap-3 tabular-nums">
          {updateState &&
          (updateState.status === 'available' ||
            updateState.status === 'downloading' ||
            updateState.status === 'downloaded') ? (
            <button
              type="button"
              onClick={() => {
                if (updateDismissed) {
                  setUpdateDismissed(false);
                } else {
                  handleInstallUpdate();
                }
              }}
              className="inline-flex items-center gap-1 rounded bg-[#F05032]/20 px-2 py-0.5 font-sans text-[10.5px] font-medium text-[#FF8A73] transition hover:bg-[#F05032] hover:text-white"
            >
              <ArrowDownToLine className="h-3 w-3" />
              <span>
                {updateState.status === 'downloading'
                  ? `${updateState.progress}%`
                  : lang === 'ru'
                    ? `Обновление v${updateState.latestVersion}`
                    : `Update v${updateState.latestVersion}`}
              </span>
            </button>
          ) : null}
          <button
            type="button"
            onClick={onOpenCommandPalette}
            className="hidden text-zinc-500 hover:text-zinc-200 sm:inline"
          >
            Ctrl+K
          </button>
          <span className="hidden text-zinc-500 md:inline">UTF-8</span>
          <span className="text-zinc-300">{user.full_name || user.email}</span>
        </div>
      </footer>

      <UpdateBanner
        update={updateState}
        lang={lang}
        dismissed={updateDismissed}
        onDismiss={() => setUpdateDismissed(true)}
        onInstall={handleInstallUpdate}
      />
    </div>
  );
};
