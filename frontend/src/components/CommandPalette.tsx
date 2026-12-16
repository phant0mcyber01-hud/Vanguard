import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Code2,
  FolderGit2,
  Globe,
  HardDrive,
  LayoutDashboard,
  Play,
  Radar,
  Search,
  Settings,
  ShieldAlert,
} from 'lucide-react';
import type { NavSection } from './Layout';
import type { Lang } from '../i18n/translations';
import type { Project } from '../types';

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  onToggleLang: () => void;
  onNavigate: (section: NavSection) => void;
  onOpenNewScan: () => void;
  onSelectProject: (projectId: string) => void;
  projects: Project[];
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  open,
  onClose,
  lang,
  onToggleLang,
  onNavigate,
  onOpenNewScan,
  onSelectProject,
  projects,
}) => {
  const [query, setQuery] = useState('');
  const [activeIndex, setActiveIndex] = useState(0);

  const actions = useMemo(() => {
    const base = [
      {
        id: 'nav-workspace',
        label:
          lang === 'ru'
            ? 'Открыть: IDE Сканер локальных папок и инспектор кода'
            : 'Open: Desktop Workspace IDE & Local Folder Scanner',
        group: 'Workbench',
        icon: HardDrive,
        run: () => onNavigate('workspace'),
      },
      {
        id: 'nav-sandbox',
        label:
          lang === 'ru'
            ? 'Открыть: Live Песочница кода (AST · CVE · Авто-патч)'
            : 'Open: Real-Time Polyglot Code Sandbox & Auto-Patch',
        group: 'Workbench',
        icon: Code2,
        run: () => onNavigate('sandbox'),
      },
      {
        id: 'act-new-scan',
        label: lang === 'ru' ? 'Запустить новое сканирование (CLI / Симулятор)' : 'Run New Security Scan (CLI / Simulator)',
        group: lang === 'ru' ? 'Быстрые действия' : 'Quick Actions',
        icon: Play,
        run: () => onOpenNewScan(),
      },
      {
        id: 'nav-dashboard',
        label: lang === 'ru' ? 'Перейти: Центр безопасности (Обзор)' : 'Go to Dashboard',
        group: lang === 'ru' ? 'Навигация' : 'Navigation',
        icon: LayoutDashboard,
        run: () => onNavigate('dashboard'),
      },
      {
        id: 'nav-findings',
        label: lang === 'ru' ? 'Перейти: Уязвимости и триаж' : 'Go to Findings & Triage',
        group: lang === 'ru' ? 'Навигация' : 'Navigation',
        icon: ShieldAlert,
        run: () => onNavigate('findings'),
      },
      {
        id: 'nav-projects',
        label: lang === 'ru' ? 'Перейти: Проекты и репозитории' : 'Go to Projects',
        group: lang === 'ru' ? 'Навигация' : 'Navigation',
        icon: FolderGit2,
        run: () => onNavigate('projects'),
      },
      {
        id: 'nav-scans',
        label: lang === 'ru' ? 'Перейти: История сканирований' : 'Go to Scan History',
        group: lang === 'ru' ? 'Навигация' : 'Navigation',
        icon: Radar,
        run: () => onNavigate('scans'),
      },
      {
        id: 'nav-reports',
        label: lang === 'ru' ? 'Перейти: Экспорт JSON и SARIF 2.1.0' : 'Go to Reports (JSON & SARIF 2.1.0)',
        group: lang === 'ru' ? 'Навигация' : 'Navigation',
        icon: BarChart3,
        run: () => onNavigate('reports'),
      },
      {
        id: 'nav-settings',
        label: lang === 'ru' ? 'Перейти: Токены CLI и настройки' : 'Go to CLI Tokens & Settings',
        group: lang === 'ru' ? 'Навигация' : 'Navigation',
        icon: Settings,
        run: () => onNavigate('settings'),
      },
      {
        id: 'act-lang',
        label: lang === 'ru' ? 'Переключить язык интерфейса на English' : 'Switch interface language to Русский',
        group: lang === 'ru' ? 'Быстрые действия' : 'Quick Actions',
        icon: Globe,
        run: () => onToggleLang(),
      },
    ];

    const projectItems = projects.map((p) => ({
      id: `proj-${p.id}`,
      label: `${p.name} (${p.repository_name})`,
      group: lang === 'ru' ? 'Проекты' : 'Projects',
      icon: FolderGit2,
      run: () => onSelectProject(p.id),
    }));

    return [...base, ...projectItems];
  }, [lang, onNavigate, onOpenNewScan, onSelectProject, onToggleLang, projects]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return actions;
    return actions.filter(
      (a) => a.label.toLowerCase().includes(q) || a.group.toLowerCase().includes(q),
    );
  }, [actions, query]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setActiveIndex((prev) => (filtered.length ? (prev + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setActiveIndex((prev) =>
          filtered.length ? (prev - 1 + filtered.length) % filtered.length : 0,
        );
      } else if (e.key === 'Enter' && filtered[activeIndex]) {
        e.preventDefault();
        filtered[activeIndex].run();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, filtered, activeIndex, onClose]);

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-[65] flex items-start justify-center bg-black/70 px-4 pt-20 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Command palette"
      onClick={onClose}
    >
      <div
        className="vg-modal-enter w-full max-w-xl overflow-hidden rounded-2xl border border-[#282D3A] bg-[#111318] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="relative border-b border-[#222630] px-4 py-3">
          <Search
            className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
            aria-hidden="true"
          />
          <input
            type="text"
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              lang === 'ru'
                ? 'Введите команду, раздел или проект...'
                : 'Type a command, section, or project...'
            }
            className="w-full border-0 bg-transparent pl-8 pr-12 py-1 text-sm text-zinc-100 placeholder:text-zinc-500 focus-visible:outline-none"
          />
          <kbd className="absolute right-4 top-1/2 -translate-y-1/2 rounded border border-[#282D3A] bg-[#0A0B0E] px-1.5 py-0.5 font-mono text-[10px] text-zinc-500">
            ESC
          </kbd>
        </div>

        <div className="max-h-80 overflow-y-auto p-2">
          {filtered.length === 0 ? (
            <p className="px-3 py-8 text-center text-xs text-zinc-500">
              {lang === 'ru' ? 'Ничего не найдено' : 'No matching commands'}
            </p>
          ) : (
            filtered.map((item, idx) => {
              const Icon = item.icon;
              const isSelected = idx === activeIndex;
              return (
                <button
                  key={item.id}
                  type="button"
                  onMouseEnter={() => setActiveIndex(idx)}
                  onClick={() => {
                    item.run();
                    onClose();
                  }}
                  className={`flex w-full items-center justify-between gap-3 rounded-lg px-3 py-2.5 text-left text-xs transition ${
                    isSelected ? 'bg-[#F05032] text-white' : 'text-zinc-300 hover:bg-[#161921]'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="truncate font-medium">{item.label}</span>
                  </div>
                  <span
                    className={`shrink-0 font-mono text-[10px] ${
                      isSelected ? 'text-white/80' : 'text-zinc-500'
                    }`}
                  >
                    {item.group}
                  </span>
                </button>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
