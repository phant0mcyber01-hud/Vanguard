import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  Filter,
  Layers,
  MoreHorizontal,
  Search,
  Slash,
  Table2,
} from 'lucide-react';
import { api } from '../api/client';
import type { Finding, FindingStatus, Severity } from '../types';
import { FindingDrawer } from '../components/FindingDrawer';
import { SeverityBadge } from '../components/SeverityBadge';
import { FindingStatusBadge } from '../components/StatusBadge';
import { type Lang, translations } from '../i18n/translations';
import { useToast } from '../components/Toast';

interface FindingsPageProps {
  lang: Lang;
  externalSearch: string;
}

/** Linear-inspired 4-bar severity signal icon */
const SeveritySignal: React.FC<{ severity: Severity }> = ({ severity }) => {
  const level =
    severity === 'CRITICAL'
      ? 4
      : severity === 'HIGH'
        ? 3
        : severity === 'MEDIUM'
          ? 2
          : severity === 'LOW'
            ? 1
            : 0;
  const activeColor =
    severity === 'CRITICAL'
      ? '#EF4444'
      : severity === 'HIGH'
        ? '#F97316'
        : severity === 'MEDIUM'
          ? '#EAB308'
          : '#3B82F6';

  return (
    <svg
      width="16"
      height="14"
      viewBox="0 0 16 14"
      fill="none"
      aria-hidden="true"
      className="shrink-0"
    >
      {[0, 1, 2, 3].map((bar) => (
        <rect
          key={bar}
          x={bar * 4}
          y={10 - bar * 2.5}
          width="2.6"
          height={4 + bar * 2.5}
          rx="0.8"
          fill={bar < level ? activeColor : '#2C313E'}
        />
      ))}
    </svg>
  );
};

const LinearStatusIcon: React.FC<{ status: FindingStatus }> = ({ status }) => {
  if (status === 'CONFIRMED') return <Clock className="h-4 w-4 shrink-0 text-[#F05032]" />;
  if (status === 'RESOLVED') return <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />;
  if (status === 'IGNORED') return <Slash className="h-4 w-4 shrink-0 text-zinc-500" />;
  return <Circle className="h-4 w-4 shrink-0 text-zinc-300" />;
};

const GROUP_ORDER: FindingStatus[] = ['CONFIRMED', 'OPEN', 'RESOLVED', 'IGNORED'];

export const FindingsPage: React.FC<FindingsPageProps> = ({ lang, externalSearch }) => {
  const t = translations[lang].findings;
  const { pushToast } = useToast();
  const [viewMode, setViewMode] = useState<'grouped' | 'table'>('grouped');
  const [findings, setFindings] = useState<Finding[]>([]);
  const [total, setTotal] = useState(0);
  const [severity, setSeverity] = useState('');
  const [tool, setTool] = useState('');
  const [status, setStatus] = useState('');
  const [localSearch, setLocalSearch] = useState(externalSearch);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Finding | null>(null);
  const [rowMenuId, setRowMenuId] = useState<string | null>(null);

  useEffect(() => {
    setLocalSearch(externalSearch);
  }, [externalSearch]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.listFindings({
        severity: severity || undefined,
        tool: tool || undefined,
        status: status || undefined,
        search: localSearch || undefined,
        pageSize: 100,
      });
      setFindings(res.items);
      setTotal(res.total);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const timer = setTimeout(load, 160);
    return () => clearTimeout(timer);
  }, [severity, tool, status, localSearch]);

  const handleStatusChange = async (
    findingId: string,
    newStatus: FindingStatus,
    comment?: string,
  ) => {
    const updated = await api.updateFindingStatus(findingId, newStatus, comment);
    setFindings((prev) => prev.map((f) => (f.id === findingId ? updated : f)));
    if (selected?.id === findingId) {
      setSelected(updated);
    }
  };

  const quickTriage = async (f: Finding, next: FindingStatus, e: React.MouseEvent) => {
    e.stopPropagation();
    setRowMenuId(null);
    await handleStatusChange(f.id, next);
    pushToast(`${f.tool.toUpperCase()} -> ${next}`, 'success');
  };

  const shortCode = (f: Finding) => {
    const prefix =
      f.tool === 'semgrep' ? 'SEM' : f.tool === 'trivy' ? 'TRV' : f.tool === 'gitleaks' ? 'GIT' : 'VG';
    return `${prefix}-${f.fingerprint.slice(0, 4).toUpperCase()}`;
  };

  return (
    <div className="vg-page-enter space-y-5" onClick={() => setRowMenuId(null)}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">{t.title}</h1>
          <p className="mt-1 text-sm text-zinc-400">{t.subtitle}</p>
        </div>

        {/* View Mode Switcher: Linear Grouped vs Kyntra Table */}
        <div className="inline-flex rounded-xl border border-[#222630] bg-[#111318] p-1 text-xs font-medium">
          <button
            type="button"
            onClick={() => setViewMode('grouped')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
              viewMode === 'grouped' ? 'bg-[#1A1E28] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{t.groupedView}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition ${
              viewMode === 'table' ? 'bg-[#1A1E28] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            <span>{t.tableView}</span>
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-[#222630] bg-[#111318] p-3.5">
        <div className="relative min-w-[220px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder={
              lang === 'ru'
                ? 'Поиск по заголовку, правилу или пути к файлу...'
                : 'Search by title, rule ID, or file path...'
            }
            className="w-full pl-10 pr-3 py-2 text-sm placeholder:text-zinc-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Filter className="h-4 w-4 text-zinc-500" aria-hidden="true" />
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            aria-label="Filter by severity"
            className="text-xs"
          >
            <option value="">{t.allSeverities}</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
            <option value="INFO">Info</option>
          </select>

          <select
            value={tool}
            onChange={(e) => setTool(e.target.value)}
            aria-label="Filter by analyzer"
            className="text-xs"
          >
            <option value="">{t.allTools}</option>
            <option value="semgrep">Semgrep</option>
            <option value="trivy">Trivy</option>
            <option value="gitleaks">Gitleaks</option>
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filter by status"
            className="text-xs"
          >
            <option value="">{t.allStatuses}</option>
            <option value="OPEN">Open</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="RESOLVED">Resolved</option>
            <option value="IGNORED">Ignored</option>
          </select>
        </div>
      </div>

      {loading ? (
        <div className="rounded-2xl border border-[#222630] bg-[#111318] p-10 text-center text-xs text-zinc-500">
          Loading findings...
        </div>
      ) : findings.length === 0 ? (
        <div className="rounded-2xl border border-[#222630] bg-[#111318] p-12 text-center text-xs text-zinc-500">
          {lang === 'ru' ? 'Находки по текущим фильтрам не обнаружены.' : 'No findings match your current filters.'}
        </div>
      ) : viewMode === 'grouped' ? (
        /* LINEAR-INSPIRED GROUPED ISSUE STREAM */
        <div className="overflow-hidden rounded-2xl border border-[#222630] bg-[#111318]">
          <div className="flex items-center justify-between border-b border-[#222630] px-5 py-3 text-xs text-zinc-400">
            <span className="font-medium text-zinc-200 tabular-nums">
              {total} {t.matchingCount}
            </span>
            <span className="font-mono text-[11px] text-zinc-500">Semgrep · Trivy · Gitleaks</span>
          </div>

          {GROUP_ORDER.map((groupStatus) => {
            const items = findings.filter((f) => f.status === groupStatus);
            if (items.length === 0) return null;
            return (
              <div key={groupStatus} className="border-b border-[#222630] last:border-b-0">
                {/* Group Header */}
                <div className="flex items-center gap-2.5 bg-[#151820] px-5 py-2.5">
                  <LinearStatusIcon status={groupStatus} />
                  <span className="text-xs font-semibold text-zinc-200">{groupStatus}</span>
                  <span className="font-mono text-xs text-zinc-500 tabular-nums">
                    {items.length}
                  </span>
                </div>

                {/* Crisp Linear Issue Rows */}
                <div className="divide-y divide-[#1D202A]">
                  {items.map((f) => (
                    <div
                      key={f.id}
                      onClick={() => setSelected(f)}
                      className="group flex cursor-pointer items-center justify-between gap-3 px-5 py-3 transition hover:bg-[#171A23]"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-3">
                        <SeveritySignal severity={f.severity} />
                        <span className="w-20 shrink-0 font-mono text-xs text-zinc-500">
                          {shortCode(f)}
                        </span>
                        <LinearStatusIcon status={f.status} />
                        <span className="truncate text-sm font-medium text-zinc-100 group-hover:text-white">
                          {f.title}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <span className="hidden max-w-[230px] truncate font-mono text-xs text-zinc-500 md:inline-block">
                          {f.file_path}
                          {f.line_start ? `:${f.line_start}` : ''}
                        </span>
                        <SeverityBadge severity={f.severity} />

                        {f.status !== 'RESOLVED' ? (
                          <button
                            type="button"
                            onClick={(e) => quickTriage(f, 'RESOLVED', e)}
                            className="hidden rounded-md border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[11px] font-medium text-emerald-400 opacity-0 transition hover:bg-emerald-500/20 group-hover:opacity-100 sm:inline-block"
                          >
                            Resolve
                          </button>
                        ) : null}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        /* KYNTRA-INSPIRED HIGH-DENSITY VULNERABILITIES TABLE */
        <div className="overflow-hidden rounded-2xl border border-[#222630] bg-[#111318]">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#222630] bg-[#0D0F14] text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <th className="px-5 py-3">Severity</th>
                  <th className="px-4 py-3">Vulnerability</th>
                  <th className="px-4 py-3">File &amp; Line</th>
                  <th className="px-4 py-3">Tool</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222630]">
                {findings.map((f) => (
                  <tr
                    key={f.id}
                    onClick={() => setSelected(f)}
                    className="cursor-pointer transition hover:bg-[#161921]"
                  >
                    <td className="px-5 py-3">
                      <SeverityBadge severity={f.severity} />
                    </td>
                    <td className="max-w-md px-4 py-3">
                      <p className="truncate font-medium text-zinc-100">{f.title}</p>
                      <p className="truncate font-mono text-[11px] text-zinc-500">{f.rule_id}</p>
                    </td>
                    <td className="max-w-xs px-4 py-3 font-mono text-xs text-zinc-400">
                      <span className="block truncate">
                        {f.file_path}
                        {f.line_start ? `:${f.line_start}` : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded border border-[#222630] bg-[#0A0B0E] px-2 py-0.5 font-mono text-xs text-zinc-300">
                        {f.tool}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-400">
                      {f.project_name || f.project_id.slice(0, 8)}
                    </td>
                    <td className="px-4 py-3">
                      <FindingStatusBadge status={f.status} />
                    </td>
                    <td className="relative px-5 py-3 text-right">
                      <button
                        type="button"
                        aria-label="Finding actions"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRowMenuId((cur) => (cur === f.id ? null : f.id));
                        }}
                        className="rounded-lg border border-[#222630] bg-[#0A0B0E] p-1.5 text-zinc-400 hover:border-zinc-600 hover:text-zinc-100"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>

                      {rowMenuId === f.id ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="vg-modal-enter absolute right-5 top-11 z-20 w-44 rounded-xl border border-[#282D3A] bg-[#141720] p-1.5 text-left text-xs shadow-2xl"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setRowMenuId(null);
                              setSelected(f);
                            }}
                            className="block w-full rounded-lg px-2.5 py-1.5 text-left text-zinc-200 hover:bg-[#1C202B]"
                          >
                            View details
                          </button>
                          <button
                            type="button"
                            onClick={(e) => quickTriage(f, 'CONFIRMED', e)}
                            className="block w-full rounded-lg px-2.5 py-1.5 text-left text-[#FF8A73] hover:bg-[#1C202B]"
                          >
                            Mark Confirmed
                          </button>
                          <button
                            type="button"
                            onClick={(e) => quickTriage(f, 'RESOLVED', e)}
                            className="block w-full rounded-lg px-2.5 py-1.5 text-left text-emerald-400 hover:bg-[#1C202B]"
                          >
                            Mark Resolved
                          </button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <FindingDrawer
        finding={selected}
        onClose={() => setSelected(null)}
        onStatusChange={handleStatusChange}
      />
    </div>
  );
};
