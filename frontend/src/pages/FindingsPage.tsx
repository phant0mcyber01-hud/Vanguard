import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Circle,
  Clock,
  Layers,
  MoreHorizontal,
  Search,
  Slash,
  Table2,
  X,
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
          fill={bar < level ? activeColor : '#262A36'}
        />
      ))}
    </svg>
  );
};

const LinearStatusIcon: React.FC<{ status: FindingStatus }> = ({ status }) => {
  if (status === 'CONFIRMED') return <Clock className="h-3.5 w-3.5 shrink-0 text-[#F05032]" />;
  if (status === 'RESOLVED') return <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-emerald-400" />;
  if (status === 'IGNORED') return <Slash className="h-3.5 w-3.5 shrink-0 text-zinc-500" />;
  return <Circle className="h-3.5 w-3.5 shrink-0 text-zinc-300" />;
};

const GROUP_ORDER: FindingStatus[] = ['CONFIRMED', 'OPEN', 'RESOLVED', 'IGNORED'];
const SEVERITY_PILLS: { id: string; label: string }[] = [
  { id: '', label: 'All' },
  { id: 'CRITICAL', label: 'Critical' },
  { id: 'HIGH', label: 'High' },
  { id: 'MEDIUM', label: 'Medium' },
  { id: 'LOW', label: 'Low' },
];
const TOOL_PILLS: { id: string; label: string }[] = [
  { id: '', label: 'All Engines' },
  { id: 'semgrep', label: 'Semgrep / AST' },
  { id: 'trivy', label: 'Trivy / CVE' },
  { id: 'gitleaks', label: 'Gitleaks' },
];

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
    const timer = setTimeout(load, 150);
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
      f.tool === 'semgrep'
        ? 'SEM'
        : f.tool === 'trivy'
          ? 'TRV'
          : f.tool === 'gitleaks'
            ? 'GIT'
            : 'VG';
    return `${prefix}-${f.fingerprint.slice(0, 4).toUpperCase()}`;
  };

  const hasFilters = Boolean(severity || tool || status || localSearch);

  return (
    <div className="vg-page-enter space-y-4" onClick={() => setRowMenuId(null)}>
      {/* Linear Desktop Header Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">{t.title}</h1>
          <span className="rounded-md border border-[#1D212B] bg-[#101218] px-2 py-0.5 font-mono text-xs text-zinc-400 tabular-nums">
            {total}
          </span>
        </div>

        <div className="inline-flex rounded-lg border border-[#1D212B] bg-[#101218] p-0.5 text-xs font-medium">
          <button
            type="button"
            onClick={() => setViewMode('grouped')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 transition ${
              viewMode === 'grouped' ? 'bg-[#191D27] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            <span>{t.groupedView}</span>
          </button>
          <button
            type="button"
            onClick={() => setViewMode('table')}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 transition ${
              viewMode === 'table' ? 'bg-[#191D27] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Table2 className="h-3.5 w-3.5" />
            <span>{t.tableView}</span>
          </button>
        </div>
      </div>

      {/* Custom Segmented Pill Filter Bar (Zero Ugly Native Select Inputs!) */}
      <div className="vg-panel flex flex-wrap items-center gap-2.5 rounded-xl p-2.5">
        <div className="relative min-w-[200px] flex-1">
          <Search
            className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder={
              lang === 'ru'
                ? 'Фильтр по названию, CWE, правилу или файлу…'
                : 'Filter by title, CWE, rule ID, or file…'
            }
            className="h-7 w-full bg-[#08090C] pl-8 pr-2.5 py-0 text-xs placeholder:text-zinc-500"
          />
        </div>

        {/* Severity Segmented Pills */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#1D212B] bg-[#08090C] p-0.5">
          {SEVERITY_PILLS.map((p) => (
            <button
              key={p.id || 'all-sev'}
              type="button"
              onClick={() => setSeverity(p.id)}
              className={`rounded-md px-2 py-1 text-[11px] font-medium transition ${
                severity === p.id
                  ? 'bg-[#191D28] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {/* Engine Segmented Pills */}
        <div className="flex flex-wrap items-center gap-1 rounded-lg border border-[#1D212B] bg-[#08090C] p-0.5">
          {TOOL_PILLS.map((p) => (
            <button
              key={p.id || 'all-tool'}
              type="button"
              onClick={() => setTool(p.id)}
              className={`rounded-md px-2 py-1 font-mono text-[11px] transition ${
                tool === p.id
                  ? 'bg-[#F05032] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {p.label}
            </button>
          ))}
        </div>

        {hasFilters ? (
          <button
            type="button"
            onClick={() => {
              setSeverity('');
              setTool('');
              setStatus('');
              setLocalSearch('');
            }}
            className="inline-flex items-center gap-1 rounded-md border border-dashed border-zinc-700 px-2 py-1 text-[11px] text-zinc-400 hover:border-zinc-500 hover:text-white"
          >
            <X className="h-3 w-3" />
            <span>Reset</span>
          </button>
        ) : null}
      </div>

      {loading ? (
        <div className="vg-panel rounded-xl p-10 text-center text-xs text-zinc-500">
          Loading findings…
        </div>
      ) : findings.length === 0 ? (
        <div className="vg-panel rounded-xl p-12 text-center text-xs text-zinc-500">
          {lang === 'ru'
            ? 'Находки по выбранным фильтрам не обнаружены.'
            : 'No findings match your current filters.'}
        </div>
      ) : viewMode === 'grouped' ? (
        <div className="vg-panel overflow-hidden rounded-xl">
          {GROUP_ORDER.map((groupStatus) => {
            const items = findings.filter((f) => f.status === groupStatus);
            if (items.length === 0) return null;
            return (
              <div key={groupStatus} className="border-b border-[#1D212B] last:border-b-0">
                <div className="flex items-center gap-2 bg-[#0C0E13] px-4 py-2">
                  <LinearStatusIcon status={groupStatus} />
                  <span className="text-xs font-semibold text-zinc-200">{groupStatus}</span>
                  <span className="font-mono text-xs text-zinc-500 tabular-nums">
                    {items.length}
                  </span>
                </div>

                <div className="divide-y divide-[#161922]">
                  {items.map((f) => (
                    <div
                      key={f.id}
                      onClick={() => setSelected(f)}
                      className="group flex cursor-pointer items-center justify-between gap-3 px-4 py-2.5 transition hover:bg-[#151822]"
                    >
                      <div className="flex min-w-0 flex-1 items-center gap-2.5">
                        <SeveritySignal severity={f.severity} />
                        <span className="w-18 shrink-0 font-mono text-[11px] text-zinc-500">
                          {shortCode(f)}
                        </span>
                        <LinearStatusIcon status={f.status} />
                        <span className="truncate text-[13px] font-medium text-zinc-100 group-hover:text-white">
                          {f.title}
                        </span>
                      </div>

                      <div className="flex shrink-0 items-center gap-2.5">
                        <span className="hidden max-w-[230px] truncate font-mono text-[11px] text-zinc-500 md:inline-block">
                          {f.file_path}
                          {f.line_start ? `:${f.line_start}` : ''}
                        </span>
                        <SeverityBadge severity={f.severity} />

                        {f.status !== 'RESOLVED' ? (
                          <button
                            type="button"
                            onClick={(e) => quickTriage(f, 'RESOLVED', e)}
                            className="hidden rounded border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10.5px] font-medium text-emerald-400 opacity-0 transition hover:bg-emerald-500/20 group-hover:opacity-100 sm:inline-block"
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
        <div className="vg-panel overflow-hidden rounded-xl">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#1D212B] bg-[#0B0D12] font-mono text-[10.5px] uppercase tracking-wider text-zinc-500">
                  <th className="px-4 py-2.5">Severity</th>
                  <th className="px-3 py-2.5">Vulnerability</th>
                  <th className="px-3 py-2.5">File &amp; Line</th>
                  <th className="px-3 py-2.5">Engine</th>
                  <th className="px-3 py-2.5">Project</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#161922]">
                {findings.map((f) => (
                  <tr
                    key={f.id}
                    onClick={() => setSelected(f)}
                    className="cursor-pointer transition hover:bg-[#151822]"
                  >
                    <td className="px-4 py-2.5">
                      <SeverityBadge severity={f.severity} />
                    </td>
                    <td className="max-w-md px-3 py-2.5">
                      <p className="truncate text-[13px] font-medium text-zinc-100">{f.title}</p>
                      <p className="truncate font-mono text-[10.5px] text-zinc-500">{f.rule_id}</p>
                    </td>
                    <td className="max-w-xs px-3 py-2.5 font-mono text-zinc-400">
                      <span className="block truncate">
                        {f.file_path}
                        {f.line_start ? `:${f.line_start}` : ''}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <span className="rounded border border-[#1D212B] bg-[#090A0E] px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                        {f.tool}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 text-zinc-400">
                      {f.project_name || f.project_id.slice(0, 8)}
                    </td>
                    <td className="px-3 py-2.5">
                      <FindingStatusBadge status={f.status} />
                    </td>
                    <td className="relative px-4 py-2.5 text-right">
                      <button
                        type="button"
                        aria-label="Finding actions"
                        onClick={(e) => {
                          e.stopPropagation();
                          setRowMenuId((cur) => (cur === f.id ? null : f.id));
                        }}
                        className="rounded-md border border-[#1D212B] bg-[#090A0E] p-1 text-zinc-400 hover:border-zinc-600 hover:text-zinc-100"
                      >
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </button>

                      {rowMenuId === f.id ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="vg-modal-enter absolute right-4 top-10 z-20 w-44 rounded-xl border border-[#282D3A] bg-[#141720] p-1.5 text-left text-xs shadow-2xl"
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
