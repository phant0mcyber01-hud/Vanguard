import React, { useState } from 'react';
import {
  BarChart3,
  ChevronDown,
  Command,
  FolderGit2,
  History,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Radar,
  Search,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { User } from '../types';
import { VanguardLogo } from './VanguardLogo';
import { type Lang, translations } from '../i18n/translations';

export type NavSection = 'dashboard' | 'projects' | 'scans' | 'findings' | 'reports' | 'settings';

interface LayoutProps {
  user: User;
  lang: Lang;
  onLangChange: (lang: Lang) => void;
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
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
  const [scansExpanded, setScansExpanded] = useState(true);

  const initials = (user.full_name || user.email)
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const renderNav = (closeMobile = false) => {
    const isRail = collapsed && !closeMobile;

    return (
      <div className="flex h-full flex-col">
        <div className="flex h-16 items-center justify-between border-b border-[#222630] px-4">
          <button
            type="button"
            onClick={() => {
              onNavigate('dashboard');
              if (closeMobile) setMobileOpen(false);
            }}
            className="flex items-center gap-2 focus-visible:outline-none"
            aria-label="Go to Dashboard"
          >
            {isRail ? (
              <VanguardLogo className="h-7 w-7" variant="dark" iconOnly />
            ) : (
              <VanguardLogo className="h-7 w-auto" variant="dark" />
            )}
          </button>

          {closeMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
              className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              aria-label={isRail ? 'Expand sidebar' : 'Collapse sidebar'}
              className="hidden rounded-lg border border-[#222630] bg-[#0A0B0E] p-1.5 text-zinc-400 transition hover:text-zinc-100 lg:inline-flex"
            >
              {isRail ? (
                <PanelLeftOpen className="h-3.5 w-3.5" />
              ) : (
                <PanelLeftClose className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>

        <nav className="flex-1 space-y-1 overflow-y-auto px-3 py-4" aria-label="Primary navigation">
          {/* Dashboard */}
          <button
            type="button"
            onClick={() => {
              onNavigate('dashboard');
              if (closeMobile) setMobileOpen(false);
            }}
            title={t.nav.dashboard}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
              activeSection === 'dashboard'
                ? 'bg-[#F05032] text-white shadow-sm shadow-[#F05032]/30'
                : 'text-zinc-400 hover:bg-[#161921] hover:text-zinc-100'
            } ${isRail ? 'justify-center px-0' : ''}`}
          >
            <LayoutDashboard className="h-4 w-4 shrink-0" />
            {!isRail ? <span>{t.nav.dashboard}</span> : null}
          </button>

          {/* Projects */}
          <button
            type="button"
            onClick={() => {
              onNavigate('projects');
              if (closeMobile) setMobileOpen(false);
            }}
            title={t.nav.projects}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
              activeSection === 'projects'
                ? 'bg-[#F05032] text-white shadow-sm shadow-[#F05032]/30'
                : 'text-zinc-400 hover:bg-[#161921] hover:text-zinc-100'
            } ${isRail ? 'justify-center px-0' : ''}`}
          >
            <FolderGit2 className="h-4 w-4 shrink-0" />
            {!isRail ? <span>{t.nav.projects}</span> : null}
          </button>

          {/* Kyntra-style Expandable Scans Tree */}
          <div>
            <button
              type="button"
              onClick={() => {
                if (isRail) {
                  onNavigate('scans');
                } else {
                  setScansExpanded((v) => !v);
                  onNavigate('scans');
                }
                if (closeMobile) setMobileOpen(false);
              }}
              title={t.nav.scans}
              className={`flex w-full items-center justify-between rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                activeSection === 'scans'
                  ? 'bg-[#F05032] text-white shadow-sm shadow-[#F05032]/30'
                  : 'text-zinc-400 hover:bg-[#161921] hover:text-zinc-100'
              } ${isRail ? 'justify-center px-0' : ''}`}
            >
              <span className="flex items-center gap-3">
                <Radar className="h-4 w-4 shrink-0" />
                {!isRail ? <span>{t.nav.scans}</span> : null}
              </span>
              {!isRail ? (
                <ChevronDown
                  className={`h-3.5 w-3.5 transition-transform ${scansExpanded ? 'rotate-180' : ''}`}
                />
              ) : null}
            </button>

            {!isRail && scansExpanded ? (
              <div className="mt-1 ml-4 space-y-0.5 border-l border-[#222630] pl-3">
                <button
                  type="button"
                  onClick={() => {
                    onOpenNewScan();
                    if (closeMobile) setMobileOpen(false);
                  }}
                  className="flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-zinc-400 transition hover:bg-[#161921] hover:text-white"
                >
                  <Plus className="h-3.5 w-3.5 text-[#F05032]" />
                  <span>{t.nav.newScan}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onNavigate('scans');
                    if (closeMobile) setMobileOpen(false);
                  }}
                  className={`flex w-full items-center gap-2 rounded-md px-2.5 py-1.5 text-xs transition ${
                    activeSection === 'scans'
                      ? 'bg-[#161921] font-medium text-zinc-100'
                      : 'text-zinc-400 hover:bg-[#161921] hover:text-zinc-200'
                  }`}
                >
                  <History className="h-3.5 w-3.5" />
                  <span>{lang === 'ru' ? 'История' : 'History'}</span>
                </button>
              </div>
            ) : null}
          </div>

          {/* Findings / Vulnerabilities */}
          <button
            type="button"
            onClick={() => {
              onNavigate('findings');
              if (closeMobile) setMobileOpen(false);
            }}
            title={t.nav.findings}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
              activeSection === 'findings'
                ? 'bg-[#F05032] text-white shadow-sm shadow-[#F05032]/30'
                : 'text-zinc-400 hover:bg-[#161921] hover:text-zinc-100'
            } ${isRail ? 'justify-center px-0' : ''}`}
          >
            <ShieldAlert className="h-4 w-4 shrink-0" />
            {!isRail ? <span>{t.nav.findings}</span> : null}
          </button>

          {/* Reports */}
          <button
            type="button"
            onClick={() => {
              onNavigate('reports');
              if (closeMobile) setMobileOpen(false);
            }}
            title={t.nav.reports}
            className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
              activeSection === 'reports'
                ? 'bg-[#F05032] text-white shadow-sm shadow-[#F05032]/30'
                : 'text-zinc-400 hover:bg-[#161921] hover:text-zinc-100'
            } ${isRail ? 'justify-center px-0' : ''}`}
          >
            <BarChart3 className="h-4 w-4 shrink-0" />
            {!isRail ? <span>{t.nav.reports}</span> : null}
          </button>
        </nav>

        {/* Bottom Settings + Sign Out (matching Kyntra layout) */}
        <div className="border-t border-[#222630] p-3 space-y-1">
          <button
            type="button"
            onClick={() => {
              onNavigate('settings');
              if (closeMobile) setMobileOpen(false);
            }}
            title={t.nav.settings}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition ${
              activeSection === 'settings'
                ? 'bg-[#161921] text-white border border-[#282D3A]'
                : 'text-zinc-400 hover:bg-[#161921] hover:text-zinc-100'
            } ${isRail ? 'justify-center px-0' : ''}`}
          >
            <Settings className="h-4 w-4 shrink-0" />
            {!isRail ? <span>{t.nav.settings}</span> : null}
          </button>

          <button
            type="button"
            onClick={onLogout}
            title={t.nav.signOut}
            className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-zinc-400 transition hover:bg-red-500/10 hover:text-red-400 ${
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
    <div className="vg-ambient-shell flex min-h-[100dvh] bg-[#0A0B0E] text-[#F4F4F5]">
      {/* Desktop sidebar */}
      <aside
        className={`hidden shrink-0 border-r border-[#222630] bg-[#111318] transition-[width] duration-200 lg:block ${
          collapsed ? 'w-[72px]' : 'w-60'
        }`}
      >
        <div className="sticky top-0 h-screen">{renderNav(false)}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 border-r border-[#222630] bg-[#111318] shadow-2xl">
            {renderNav(true)}
          </div>
          <div
            className="flex-1 bg-black/60 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      ) : null}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-[#222630] bg-[#0A0B0E]/90 px-4 backdrop-blur-md lg:px-8">
          <div className="flex flex-1 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation menu"
              className="rounded-lg border border-[#222630] bg-[#111318] p-2 text-zinc-300 hover:bg-[#161921] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>

            <div className="relative w-full max-w-md">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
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
                className="w-full pl-10 pr-3 py-2 text-sm placeholder:text-zinc-500"
              />
            </div>

            <button
              type="button"
              onClick={onOpenCommandPalette}
              className="hidden items-center gap-1.5 rounded-lg border border-[#222630] bg-[#111318] px-2.5 py-2 text-xs text-zinc-400 transition hover:border-zinc-600 hover:text-zinc-100 md:inline-flex"
              aria-label="Open command palette"
            >
              <Command className="h-3.5 w-3.5" />
              <span className="font-mono text-[11px]">Ctrl K</span>
            </button>
          </div>

          <div className="flex items-center gap-2.5">
            {/* Language Switcher RU / EN */}
            <div className="inline-flex rounded-lg border border-[#222630] bg-[#111318] p-0.5 text-[11px] font-medium">
              <button
                type="button"
                onClick={() => onLangChange('ru')}
                className={`rounded-md px-2 py-1 transition ${
                  lang === 'ru' ? 'bg-[#161921] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                RU
              </button>
              <button
                type="button"
                onClick={() => onLangChange('en')}
                className={`rounded-md px-2 py-1 transition ${
                  lang === 'en' ? 'bg-[#161921] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                EN
              </button>
            </div>

            {/* User Account Pill (Kyntra-inspired) */}
            <div className="flex items-center gap-2.5 rounded-xl border border-[#222630] bg-[#111318] px-2.5 py-1.5">
              <div
                className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#F05032] text-xs font-semibold text-white"
                title={user.email}
              >
                {initials || 'VG'}
              </div>
              <div className="hidden text-left sm:block">
                <p className="max-w-[150px] truncate text-xs font-medium leading-tight text-zinc-200">
                  {user.full_name || user.email.split('@')[0]}
                </p>
                <p className="text-[10px] leading-tight text-zinc-500">AppSec Operator</p>
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
};
