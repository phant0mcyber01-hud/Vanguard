import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  BarChart3,
  Code2,
  Command,
  Cpu,
  FolderGit2,
  GitBranch,
  HardDrive,
  LayoutDashboard,
  Lock,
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
import type { User } from '../types';
import { VanguardLogo } from './VanguardLogo';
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
  const isElectron = Boolean(window.vanguardDesktop?.isDesktop);

  const initials = (user.full_name || user.email)
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const workbenchItems: {
    id: NavSection;
    label: string;
    badge?: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'dashboard', label: t.nav.dashboard, icon: LayoutDashboard },
    {
      id: 'workspace',
      label: lang === 'ru' ? 'IDE Сканер диска' : 'Workspace IDE',
      badge: 'NEW',
      icon: HardDrive,
    },
    {
      id: 'sandbox',
      label: lang === 'ru' ? 'Live Песочница' : 'Code Sandbox',
      badge: 'AST',
      icon: Code2,
    },
  ];

  const opsItems: {
    id: NavSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[] = [
    { id: 'findings', label: t.nav.findings, icon: ShieldAlert },
    { id: 'projects', label: t.nav.projects, icon: FolderGit2 },
    { id: 'scans', label: t.nav.scans, icon: Radar },
    { id: 'reports', label: t.nav.reports, icon: BarChart3 },
  ];

  const renderSidebarContent = (closeMobile = false) => {
    const isRail = collapsed && !closeMobile;

    const renderBtn = (item: {
      id: NavSection;
      label: string;
      badge?: string;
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
          className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-[13px] font-medium transition ${
            active
              ? 'bg-[#F05032] text-white shadow-[0_2px_12px_rgba(240,80,50,0.35)]'
              : 'text-zinc-400 hover:bg-[#151821] hover:text-zinc-100'
          } ${isRail ? 'justify-center px-0' : ''}`}
        >
          <span className="flex min-w-0 items-center gap-2.5">
            <Icon className="h-4 w-4 shrink-0" />
            {!isRail ? <span className="truncate">{item.label}</span> : null}
          </span>
          {!isRail && item.badge ? (
            <span
              className={`rounded px-1.5 py-0.5 font-mono text-[9px] font-semibold ${
                active
                  ? 'bg-black/25 text-white'
                  : 'border border-[#F05032]/35 bg-[#F05032]/12 text-[#FF8A73]'
              }`}
            >
              {item.badge}
            </span>
          ) : null}
        </button>
      );
    };

    return (
      <div className="flex h-full flex-col select-none">
        {/* Workspace Switcher Row inside Sidebar */}
        <div className="flex h-12 items-center justify-between border-b border-[#1D212B] px-3.5">
          <button
            type="button"
            onClick={() => {
              onNavigate('dashboard');
              if (closeMobile) setMobileOpen(false);
            }}
            className="flex items-center gap-2 focus-visible:outline-none"
            aria-label="Vanguard Home"
          >
            {isRail ? (
              <VanguardLogo className="h-6 w-6" variant="dark" iconOnly />
            ) : (
              <VanguardLogo className="h-6 w-auto" variant="dark" />
            )}
          </button>

          {closeMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="rounded-md p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={isRail ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden rounded-md border border-[#1D212B] bg-[#0A0B0E] p-1 text-zinc-400 transition hover:text-zinc-100 lg:inline-flex"
            >
              {isRail ? (
                <PanelLeftOpen className="h-3.5 w-3.5" />
              ) : (
                <PanelLeftClose className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>

        {/* Quick Action Button (Linear "+ New issue" style) */}
        <div className="px-2.5 pt-3 pb-1">
          <button
            type="button"
            onClick={() => {
              onOpenNewScan();
              if (closeMobile) setMobileOpen(false);
            }}
            title={t.nav.newScan}
            className={`flex w-full items-center justify-center gap-2 rounded-lg border border-[#282D3B] bg-[#141720] px-2.5 py-1.5 text-xs font-medium text-zinc-200 shadow-[inset_0_1px_0_rgba(255,255,255,0.05)] transition hover:border-[#F05032]/50 hover:bg-[#181C27] hover:text-white`}
          >
            <Plus className="h-3.5 w-3.5 text-[#F05032]" />
            {!isRail ? <span>{t.nav.newScan}</span> : null}
          </button>
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto px-2.5 py-3" aria-label="Primary">
          <div className="space-y-0.5">
            {!isRail ? (
              <p className="px-2.5 pb-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                Workbench
              </p>
            ) : null}
            {workbenchItems.map(renderBtn)}
          </div>

          <div className="space-y-0.5">
            {!isRail ? (
              <p className="px-2.5 pb-1 font-mono text-[10px] font-semibold uppercase tracking-wider text-zinc-500">
                SecOps
              </p>
            ) : null}
            {opsItems.map(renderBtn)}
          </div>
        </nav>

        {/* Bottom Operator & Settings Dock */}
        <div className="border-t border-[#1D212B] p-2.5 space-y-0.5">
          <button
            type="button"
            onClick={() => {
              onNavigate('settings');
              if (closeMobile) setMobileOpen(false);
            }}
            title={t.nav.settings}
            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] font-medium transition ${
              activeSection === 'settings'
                ? 'bg-[#171A24] text-white border border-[#282D3A]'
                : 'text-zinc-400 hover:bg-[#151821] hover:text-zinc-100'
            } ${isRail ? 'justify-center px-0' : ''}`}
          >
            <Settings className="h-4 w-4 shrink-0" />
            {!isRail ? <span>{t.nav.settings}</span> : null}
          </button>

          <button
            type="button"
            onClick={onLogout}
            title={t.nav.signOut}
            className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13px] text-zinc-400 transition hover:bg-red-500/10 hover:text-red-400 ${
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
    <div className="flex h-[100dvh] flex-col overflow-hidden bg-[#08090C] text-[#F4F4F5]">
      {/* TOP NATIVE DESKTOP WINDOW TITLEBAR (Linear / Cursor Desktop Chrome) */}
      <header className="app-drag flex h-10 shrink-0 items-center justify-between border-b border-[#1D212B] bg-[#0B0D12] px-3 select-none">
        {/* Left: Window Dots / Mobile Menu + Back/Forward + Workspace Tag */}
        <div className="app-no-drag flex items-center gap-2">
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            aria-label="Open navigation menu"
            className="rounded-md border border-[#1D212B] bg-[#11131A] p-1 text-zinc-300 lg:hidden"
          >
            <Menu className="h-3.5 w-3.5" />
          </button>

          {!isElectron ? (
            <div className="hidden items-center gap-1.5 pr-1 sm:flex" aria-hidden="true">
              <span className="h-2.5 w-2.5 rounded-full bg-[#F05032]/80" />
              <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
              <span className="h-2.5 w-2.5 rounded-full bg-zinc-700" />
            </div>
          ) : null}

          <div className="hidden items-center gap-0.5 sm:flex">
            <button
              type="button"
              disabled={!canGoBack}
              onClick={onGoBack}
              aria-label="Navigate back"
              className="rounded p-1 text-zinc-400 transition hover:bg-[#171A23] hover:text-zinc-100 disabled:opacity-30"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              disabled
              aria-label="Navigate forward"
              className="rounded p-1 text-zinc-600 opacity-30"
            >
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <span className="hidden font-mono text-[11px] text-zinc-400 md:inline-block">
            vanguard://studio/<span className="text-zinc-200">{activeSection}</span>
          </span>
        </div>

        {/* Center: Spotlight Search & Command Trigger */}
        <div className="app-no-drag mx-2 flex max-w-md flex-1 items-center gap-1.5">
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
              className="h-7 w-full rounded-md border border-[#1D212B] bg-[#07080B] pl-8 pr-14 py-0 text-xs text-zinc-200 placeholder:text-zinc-500"
            />
            <button
              type="button"
              onClick={onOpenCommandPalette}
              aria-label="Open command palette"
              className="absolute right-1.5 top-1/2 -translate-y-1/2 inline-flex items-center gap-0.5 rounded border border-[#242936] bg-[#12151D] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 hover:text-white"
            >
              <Command className="h-2.5 w-2.5" />
              <span>K</span>
            </button>
          </div>
        </div>

        {/* Right: Engine Badge + RU/EN + User + Native Electron Window Buttons */}
        <div className="app-no-drag flex items-center gap-2">
          <span className="hidden items-center gap-1.5 rounded-md border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-400 xl:inline-flex">
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" />
            POLYGLOT ENGINE
          </span>

          <div className="inline-flex rounded-md border border-[#1D212B] bg-[#11131A] p-0.5 font-mono text-[10px] font-semibold">
            <button
              type="button"
              onClick={() => onLangChange('ru')}
              className={`rounded px-1.5 py-0.5 transition ${
                lang === 'ru' ? 'bg-[#1C202B] text-white' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              RU
            </button>
            <button
              type="button"
              onClick={() => onLangChange('en')}
              className={`rounded px-1.5 py-0.5 transition ${
                lang === 'en' ? 'bg-[#1C202B] text-white' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              EN
            </button>
          </div>

          <div
            className="flex items-center gap-1.5 rounded-md border border-[#1D212B] bg-[#11131A] px-2 py-0.5"
            title={user.email}
          >
            <span className="flex h-4 w-4 items-center justify-center rounded bg-[#F05032] text-[9px] font-bold text-white">
              {initials || 'VG'}
            </span>
            <span className="hidden max-w-[120px] truncate text-[11px] font-medium text-zinc-300 sm:inline-block">
              {user.full_name || user.email.split('@')[0]}
            </span>
          </div>

          {isElectron ? (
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

      {/* MIDDLE WORKBENCH BODY: Sidebar + Scrollable Viewport */}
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

        <main className="min-w-0 flex-1 overflow-y-auto px-4 py-5 lg:px-7">
          <div className="mx-auto max-w-[1420px]">{children}</div>
        </main>
      </div>

      {/* BOTTOM DESKTOP IDE TELEMETRY STATUS BAR */}
      <footer className="flex h-6 shrink-0 items-center justify-between border-t border-[#1D212B] bg-[#0B0D12] px-3 font-mono text-[10.5px] text-zinc-400 select-none">
        <div className="flex items-center gap-3 overflow-hidden">
          <span className="inline-flex items-center gap-1 text-[#FF8A73]">
            <Lock className="h-3 w-3 text-[#F05032]" />
            <span>Zero-Source-Upload</span>
          </span>
          <span className="hidden items-center gap-1 text-zinc-500 sm:inline-flex">
            <GitBranch className="h-3 w-3" />
            <span>shell=False</span>
          </span>
          <span className="hidden items-center gap-1 text-zinc-400 md:inline-flex">
            <Cpu className="h-3 w-3 text-emerald-400" />
            <span>Engines: Python AST · SCA/CVE · IaC · Entropy · Rust Core v2.0</span>
          </span>
        </div>

        <div className="flex items-center gap-3 tabular-nums">
          <span className="hidden sm:inline">SARIF 2.1.0 / HTML / JSON</span>
          <span className="text-emerald-400">● READY</span>
        </div>
      </footer>
    </div>
  );
};
