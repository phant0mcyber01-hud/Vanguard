import React, { useEffect, useState } from 'react';
import { RefreshCw, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import type { Scan } from '../types';
import type { Lang } from '../i18n/translations';
import { ScanStatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';

interface ScansPageProps {
  onSelectScan: (scanId: string) => void;
  lang?: Lang;
}

const STATUS_TABS = ['', 'COMPLETED', 'PARTIAL', 'FAILED', 'RUNNING'] as const;

export const ScansPage: React.FC<ScansPageProps> = ({ onSelectScan, lang = 'ru' }) => {
  const { pushToast } = useToast();
  const [scans, setScans] = useState<Scan[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const load = async (st?: string) => {
    setLoading(true);
    try {
      const data = await api.listScans({ status: st || undefined });
      setScans(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(statusFilter);
  }, [statusFilter]);

  const handleDelete = async (scan: Scan, e: React.MouseEvent) => {
    e.stopPropagation();
    const label = `${scan.project_name || 'Project'} (#${scan.id.slice(0, 8)})`;
    const confirmed = window.confirm(
      lang === 'ru'
        ? `Удалить аудит ${label} и все его находки и отчёты?`
        : `Delete audit ${label} along with its findings and reports?`,
    );
    if (!confirmed) return;

    setDeletingId(scan.id);
    try {
      await api.deleteScan(scan.id);
      setScans((prev) => prev.filter((item) => item.id !== scan.id));
      pushToast(
        lang === 'ru' ? `Аудит ${label} удалён` : `Deleted audit ${label}`,
        'success',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to delete audit', 'error');
    } finally {
      setDeletingId(null);
    }
  };

  const tabLabel = (tab: string) => {
    if (!tab) return lang === 'ru' ? 'Все проверки' : 'All scans';
    if (lang !== 'ru') return tab;
    const map: Record<string, string> = {
      COMPLETED: 'Завершённые',
      PARTIAL: 'Частичные',
      FAILED: 'С ошибкой',
      RUNNING: 'Выполняются',
    };
    return map[tab] || tab;
  };

  return (
    <div className="vg-page-enter space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            {lang === 'ru' ? 'История проверок и аудитов' : 'Audit & Scan History'}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            {lang === 'ru'
              ? 'Все выполненные проверки локальных папок и Git-репозиториев с возможностью удаления.'
              : 'All completed local folder and Git repository audits with cleanup controls.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => load(statusFilter)}
          className="inline-flex items-center gap-2 rounded-lg border border-[#1E222D] bg-[#101218] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-[#161922]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>{lang === 'ru' ? 'Обновить' : 'Refresh'}</span>
        </button>
      </div>

      <div className="flex w-fit flex-wrap items-center gap-1 rounded-lg border border-[#1E222D] bg-[#0B0D12] p-1">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab || 'ALL'}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`rounded-md px-3 py-1 text-xs font-medium transition ${
              statusFilter === tab
                ? 'bg-[#191D28] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {tabLabel(tab)}
          </button>
        ))}
      </div>

      <div className="vg-panel overflow-hidden rounded-xl">
        {loading ? (
          <div className="p-8 text-center text-xs text-zinc-500">
            {lang === 'ru' ? 'Загрузка истории…' : 'Loading audits…'}
          </div>
        ) : scans.length === 0 ? (
          <div className="p-12 text-center text-xs text-zinc-500">
            {lang === 'ru'
              ? 'Проверок по выбранному фильтру нет.'
              : 'No audits match the selected filter.'}
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#1D212B] bg-[#0B0D12] text-[11px] uppercase tracking-wider text-zinc-500">
                  <th className="px-4 py-3 font-medium">
                    {lang === 'ru' ? 'Проект / Аудит' : 'Project / Audit'}
                  </th>
                  <th className="px-4 py-3 font-medium">{lang === 'ru' ? 'Статус' : 'Status'}</th>
                  <th className="px-4 py-3 font-medium">
                    {lang === 'ru' ? 'Ветка / Коммит' : 'Branch & Commit'}
                  </th>
                  <th className="px-4 py-3 font-medium">
                    {lang === 'ru' ? 'Уровни риска' : 'Severity Breakdown'}
                  </th>
                  <th className="px-4 py-3 font-medium">{lang === 'ru' ? 'Дата' : 'Started'}</th>
                  <th className="px-4 py-3 text-right font-medium">
                    {lang === 'ru' ? 'Действие' : 'Action'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171A23]">
                {scans.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => onSelectScan(s.id)}
                    className="cursor-pointer transition hover:bg-[#131722]"
                  >
                    <td className="px-4 py-3">
                      <p className="font-medium text-zinc-100">{s.project_name || 'Project'}</p>
                      <p className="font-mono text-[11px] text-zinc-500">#{s.id.slice(0, 8)}</p>
                    </td>
                    <td className="px-4 py-3">
                      <ScanStatusBadge status={s.status} />
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-400">
                      <span>{s.branch || 'local'}</span>
                      {s.commit_hash ? (
                        <span className="ml-2 text-zinc-500">{s.commit_hash.slice(0, 8)}</span>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 font-mono text-[11px] tabular-nums">
                      <div className="flex flex-wrap gap-1.5">
                        <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-red-400">
                          {s.severity_counts.CRITICAL}C
                        </span>
                        <span className="rounded bg-orange-500/15 px-1.5 py-0.5 text-orange-400">
                          {s.severity_counts.HIGH}H
                        </span>
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                          {s.severity_counts.MEDIUM}M
                        </span>
                        <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-blue-400">
                          {s.severity_counts.LOW}L
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-400 tabular-nums">
                      {new Date(s.started_at).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={deletingId === s.id}
                        onClick={(e) => handleDelete(s, e)}
                        aria-label={lang === 'ru' ? 'Удалить аудит' : 'Delete audit'}
                        title={lang === 'ru' ? 'Удалить аудит' : 'Delete audit'}
                        className="inline-flex items-center gap-1 rounded-md border border-red-500/25 bg-red-500/10 px-2.5 py-1 text-[11px] font-medium text-red-400 transition hover:bg-red-500/20 disabled:opacity-40"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>{lang === 'ru' ? 'Удалить' : 'Delete'}</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
