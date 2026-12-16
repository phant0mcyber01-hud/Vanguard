import React, { useState } from 'react';
import {
  BarChart3,
  FileCode2,
  FolderGit2,
  LayoutDashboard,
  LogOut,
  Menu,
  Radar,
  Search,
  Settings,
  ShieldAlert,
  X,
} from 'lucide-react';
import type { User } from '../types';
import { VanguardLogo } from './VanguardLogo';

export type NavSection = 'dashboard' | 'projects' | 'scans' | 'findings' | 'reports' | 'settings';

interface LayoutProps {
  user: User;
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  globalSearch: string;
  onGlobalSearchChange: (val: string) => void;
  onLogout: () => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { id: 'projects', label: 'Projects', icon: FolderGit2 },
  { id: 'scans', label: 'Scans', icon: Radar },
  { id: 'findings', label: 'Findings', icon: ShieldAlert },
  { id: 'reports', label: 'Reports', icon: BarChart3 },
  { id: 'settings', label: 'Settings', icon: Settings },
];

export const Layout: React.FC<LayoutProps> = ({
  user,
  activeSection,
  onNavigate,
  globalSearch,
  onGlobalSearchChange,
  onLogout,
  children,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);

  const initials = (user.full_name || user.email)
    .split(/[\s@._-]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() || '')
    .join('');

  const renderNav = (closeMobile = false) => (
    <div className="flex h-full flex-col">
      <div className="flex h-16 items-center justify-between border-b border-[#222630] px-5">
        <button
          type="button"
          onClick={() => {
            onNavigate('dashboard');
            if (closeMobile) setMobileOpen(false);
          }}
          className="flex items-center gap-2 focus-visible:outline-none"
          aria-label="Go to Dashboard"
        >
          <VanguardLogo className="h-7 w-auto" variant="dark" />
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
        ) : null}
      </div>

      <nav className="flex-1 space-y-1 px-3 py-4" aria-label="Primary navigation">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onNavigate(item.id);
                if (closeMobile) setMobileOpen(false);
              }}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? 'bg-[#F05032] text-white shadow-sm shadow-[#F05032]/25'
                  : 'text-zinc-400 hover:bg-[#161921] hover:text-zinc-100'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="border-t border-[#222630] p-3">
        <div className="mb-2 rounded-lg border border-[#222630] bg-[#0A0B0E] px-3 py-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-zinc-300">
            <FileCode2 className="h-3.5 w-3.5 text-[#F05032]" />
            <span>CLI Engine Ready</span>
          </div>
          <p className="mt-1 font-mono text-[11px] text-zinc-500">vanguard scan ./repo</p>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-sm text-zinc-400 transition hover:bg-red-500/10 hover:text-red-400"
        >
          <LogOut className="h-4 w-4" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-[100dvh] bg-[#0A0B0E] text-[#F4F4F5]">
      {/* Desktop sidebar */}
      <aside className="hidden w-60 shrink-0 border-r border-[#222630] bg-[#111318] lg:block">
        <div className="sticky top-0 h-screen">{renderNav(false)}</div>
      </aside>

      {/* Mobile drawer */}
      {mobileOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div className="w-64 border-r border-[#222630] bg-[#111318] shadow-2xl">
            {renderNav(true)}
          </div>
          <div className="flex-1 bg-black/60 backdrop-blur-xs" onClick={() => setMobileOpen(false)} />
        </div>
      ) : null}

      {/* Main area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-4 border-b border-[#222630] bg-[#0A0B0E]/90 px-4 backdrop-blur-md lg:px-8">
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
                placeholder="Search findings, rules, or file paths..."
                aria-label="Search findings, rules, or file paths"
                className="w-full pl-10 pr-3 py-2 text-sm placeholder:text-zinc-500"
              />
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden text-right sm:block">
              <p className="text-xs font-medium text-zinc-200">{user.full_name || user.email}</p>
              <p className="text-[11px] text-zinc-500">{user.email}</p>
            </div>
            <div
              className="flex h-8 w-8 items-center justify-center rounded-lg bg-[#F05032] text-xs font-semibold text-white"
              title={user.email}
            >
              {initials || 'VG'}
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-[1440px] flex-1 p-4 lg:p-8">{children}</main>
      </div>
    </div>
  );
};
