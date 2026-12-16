import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Download,
  ExternalLink,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Terminal,
} from 'lucide-react';
import { api } from '../api/client';
import type { DashboardSummary, Scan } from '../types';
import { ScanStatusBadge } from '../components/StatusBadge';
import type { NavSection } from '../components/Layout';
import { type Lang, translations } from '../i18n/translations';
import { useToast } from '../components/Toast';

interface DashboardPageProps {
  lang: Lang;
  onNavigate: (section: NavSection) => void;
  onSelectScan: (scanId: string) => void;
  onSelectProject: (projectId: string) => void;
  onOpenNewScan: () => void;
}

const AnimatedNumber: React.FC<{ value: number }> = ({ value }) => {
  const [display, setDisplay] = useState(0);

  useEffect(() => {
    const prefersReduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    if (prefersReduced || value === 0) {
      setDisplay(value);
      return;
    }
    let frame = 0;
    const steps = 16;
    const timer = setInterval(() => {
      frame += 1;
      const progress = 1 - Math.pow(1 - frame / steps, 3);
      setDisplay(Math.round(value * progress));
      if (frame >= steps) {
        setDisplay(value);
        clearInterval(timer);
      }
    }, 18);
    return () => clearInterval(timer);
  }, [value]);

  return <>{display}</>;
};

const DeltaBadge: React.FC<{ delta: number }> = ({ delta }) => {
  if (delta === 0) {
    return (
      <span className="rounded-full bg-zinc-800 px-2 py-0.5 font-mono text-[11px] text-zinc-400 tabular-nums">
        0
      </span>
    );
  }
  const improved = delta < 0;
  return (
    <span
      className={`rounded-full px-2 py-0.5 font-mono text-[11px] font-medium tabular-nums ${
        improved
          ? 'bg-emerald-500/15 text-emerald-400'
          : 'bg-[#F05032]/15 text-[#FF7A61]'
      }`}
    >
      {delta > 0 ? `+${delta}` : delta}
    </span>
  );
};

export const DashboardPage: React.FC<DashboardPageProps> = ({
  lang,
  onNavigate,
  onSelectScan,
  onSelectProject,
  onOpenNewScan,
}) => {
  const t = translations[lang].dashboard;
  const { pushToast } = useToast();
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [scanTab, setScanTab] = useState<'ALL' | 'COMPLETED' | 'PARTIAL'>('ALL');
  const [scanSearch, setScanSearch] = useState('');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.getDashboardSummary();
      setSummary(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load dashboard summary');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleExportSarif = async (scan: Scan, e: React.MouseEvent) => {
    e.stopPropagation();
    setOpenMenuId(null);
    try {
      const res = await api.exportReport(scan.id, 'sarif');
      const blob = new Blob([JSON.stringify(res.content, null, 2)], {
        type: 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `vanguard-${scan.id.slice(0, 8)}.sarif.json`;
      a.click();
      URL.revokeObjectURL(url);
      pushToast('SARIF 2.1.0 report downloaded', 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  };

  const medLow =
    (summary?.by_severity.MEDIUM ?? 0) +
    (summary?.by_severity.LOW ?? 0) +
    (summary?.by_severity.INFO ?? 0);

  const filteredScans = (summary?.recent_scans || []).filter((s) => {
    if (scanTab === 'COMPLETED' && s.status !== 'COMPLETED') return false;
    if (scanTab === 'PARTIAL' && s.status === 'COMPLETED') return false;
    if (scanSearch.trim()) {
      const q = scanSearch.trim().toLowerCase();
      return (
        (s.project_name || '').toLowerCase().includes(q) ||
        s.id.toLowerCase().includes(q) ||
        (s.commit_hash || '').toLowerCase().includes(q)
      );
    }
    return true;
  });

  const timelineScans = [...(summary?.recent_scans || [])].slice(0, 6).reverse();
  const maxScanTotal = Math.max(...timelineScans.map((s) => s.total_findings), 1);

  return (
    <div className="vg-page-enter space-y-6" onClick={() => setOpenMenuId(null)}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">{t.title}</h1>
          <p className="mt-1 text-sm text-zinc-400">{t.subtitle}</p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-2 rounded-lg border border-[#222630] bg-[#111318] px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-[#161921]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{t.refresh}</span>
          </button>
          <button
            type="button"
            onClick={onOpenNewScan}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-3.5 py-2 text-xs font-medium text-white shadow-sm shadow-[#F05032]/25 transition hover:bg-[#DC4225]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.newScan}</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      ) : null}

      {/* Kyntra-style 4 Signature KPI Cards with Animated Numbers & Trend Deltas */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-2xl border border-[#222630] bg-[#111318] p-5 transition hover:border-[#2E3442]">
          <p className="text-xs font-medium text-zinc-400">{t.totalFindings}</p>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <p className="text-3xl font-semibold text-zinc-100 tabular-nums">
              <AnimatedNumber value={summary?.total_findings ?? 0} />
            </p>
            <DeltaBadge delta={summary?.deltas?.total ?? 0} />
          </div>
          <p className="mt-2 text-xs text-zinc-500 tabular-nums">
            {summary?.open_findings ?? 0} {t.acrossProjects} {summary?.total_projects ?? 0}
          </p>
        </div>

        <div className="rounded-2xl border border-[#222630] bg-[#111318] p-5 transition hover:border-red-500/30">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">{t.critical}</p>
            <span className="h-2 w-2 rounded-full bg-red-500 shadow-[0_0_8px_#ef4444]" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <p className="text-3xl font-semibold text-red-400 tabular-nums">
              <AnimatedNumber value={summary?.by_severity.CRITICAL ?? 0} />
            </p>
            <DeltaBadge delta={summary?.deltas?.critical ?? 0} />
          </div>
          <p className="mt-2 text-xs text-zinc-500">{t.immediateAction}</p>
        </div>

        <div className="rounded-2xl border border-[#222630] bg-[#111318] p-5 transition hover:border-orange-500/30">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">{t.high}</p>
            <span className="h-2 w-2 rounded-full bg-orange-500" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <p className="text-3xl font-semibold text-orange-400 tabular-nums">
              <AnimatedNumber value={summary?.by_severity.HIGH ?? 0} />
            </p>
            <DeltaBadge delta={summary?.deltas?.high ?? 0} />
          </div>
          <p className="mt-2 text-xs text-zinc-500">{t.sprintPriority}</p>
        </div>

        <div className="rounded-2xl border border-[#222630] bg-[#111318] p-5 transition hover:border-[#2E3442]">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">{t.medLow}</p>
            <span className="h-2 w-2 rounded-full bg-yellow-400" />
          </div>
          <div className="mt-2.5 flex items-baseline gap-2.5">
            <p className="text-3xl font-semibold text-zinc-100 tabular-nums">
              <AnimatedNumber value={medLow} />
            </p>
            <DeltaBadge delta={summary?.deltas?.med_low ?? 0} />
          </div>
          <p className="mt-2 text-xs text-zinc-500 tabular-nums">
            {summary?.by_severity.MEDIUM ?? 0} medium &middot; {summary?.by_severity.LOW ?? 0} low
          </p>
        </div>
      </div>

      {/* Telemetry Row: Analyzer Breakdown + Stacked SVG Scan Telemetry + Triage Progress */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#222630] bg-[#111318] p-5 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-100">{t.byAnalyzer}</h2>
            <button
              type="button"
              onClick={() => onNavigate('findings')}
              className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100"
            >
              <span>{t.inspectAll}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { key: 'semgrep', name: 'Semgrep', role: 'SAST Code' },
              { key: 'trivy', name: 'Trivy', role: 'SCA & IaC' },
              { key: 'gitleaks', name: 'Gitleaks', role: 'Secrets' },
            ].map((tool) => {
              const count = summary?.by_tool?.[tool.key] ?? 0;
              return (
                <div
                  key={tool.key}
                  onClick={() => onNavigate('findings')}
                  className="cursor-pointer rounded-xl border border-[#222630] bg-[#0A0B0E] p-3.5 transition hover:border-[#F05032]/40"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-medium text-zinc-200">{tool.name}</span>
                    <span className="text-lg font-semibold text-zinc-100 tabular-nums">
                      {count}
                    </span>
                  </div>
                  <p className="mt-1 text-[11px] text-zinc-500">{tool.role}</p>
                </div>
              );
            })}
          </div>

          {/* Segmented Severity Posture Spectrum */}
          {summary && summary.total_findings > 0 ? (
            <div className="mt-4 pt-3 border-t border-[#222630]">
              <div className="flex h-2 w-full overflow-hidden rounded-full bg-[#0A0B0E]">
                <div
                  className="bg-red-500 transition-all duration-500"
                  style={{
                    width: `${(summary.by_severity.CRITICAL / summary.total_findings) * 100}%`,
                  }}
                />
                <div
                  className="bg-orange-500 transition-all duration-500"
                  style={{
                    width: `${(summary.by_severity.HIGH / summary.total_findings) * 100}%`,
                  }}
                />
                <div
                  className="bg-yellow-400 transition-all duration-500"
                  style={{
                    width: `${(summary.by_severity.MEDIUM / summary.total_findings) * 100}%`,
                  }}
                />
                <div
                  className="bg-blue-500 transition-all duration-500"
                  style={{
                    width: `${(summary.by_severity.LOW / summary.total_findings) * 100}%`,
                  }}
                />
              </div>
              <div className="mt-2 flex flex-wrap justify-between font-mono text-[11px] text-zinc-400 tabular-nums">
                <span>CRIT {summary.by_severity.CRITICAL}</span>
                <span>HIGH {summary.by_severity.HIGH}</span>
                <span>MED {summary.by_severity.MEDIUM}</span>
                <span>LOW {summary.by_severity.LOW}</span>
              </div>
            </div>
          ) : null}
        </div>

        {/* SVG Stacked Scan Telemetry */}
        <div className="rounded-2xl border border-[#222630] bg-[#111318] p-5 lg:col-span-4">
          <h2 className="text-sm font-semibold text-zinc-100">{t.scanTelemetry}</h2>
          {timelineScans.length === 0 ? (
            <p className="mt-8 text-center text-xs text-zinc-500">No scan telemetry yet</p>
          ) : (
            <div className="mt-4 flex h-36 items-end justify-between gap-2.5 pt-2">
              {timelineScans.map((sc) => {
                const totalH = Math.max((sc.total_findings / maxScanTotal) * 100, 10);
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => onSelectScan(sc.id)}
                    title={`${sc.project_name || 'Scan'} (${sc.total_findings} findings)`}
                    className="group flex flex-1 flex-col items-center gap-1.5"
                  >
                    <span className="font-mono text-[10px] text-zinc-400 opacity-80 group-hover:text-white tabular-nums">
                      {sc.total_findings}
                    </span>
                    <div className="flex h-24 w-full max-w-[28px] items-end rounded-md bg-[#0A0B0E] p-0.5">
                      <div
                        className="flex w-full flex-col overflow-hidden rounded-xs transition-all duration-500 group-hover:brightness-110"
                        style={{ height: `${totalH}%` }}
                      >
                        {sc.severity_counts.CRITICAL > 0 ? (
                          <div
                            className="w-full bg-red-500"
                            style={{ flex: sc.severity_counts.CRITICAL }}
                          />
                        ) : null}
                        {sc.severity_counts.HIGH > 0 ? (
                          <div
                            className="w-full bg-orange-500"
                            style={{ flex: sc.severity_counts.HIGH }}
                          />
                        ) : null}
                        {sc.severity_counts.MEDIUM > 0 ? (
                          <div
                            className="w-full bg-yellow-400"
                            style={{ flex: sc.severity_counts.MEDIUM }}
                          />
                        ) : null}
                        {sc.severity_counts.LOW + sc.severity_counts.INFO > 0 ? (
                          <div
                            className="w-full bg-blue-500"
                            style={{ flex: sc.severity_counts.LOW + sc.severity_counts.INFO }}
                          />
                        ) : null}
                      </div>
                    </div>
                    <span className="max-w-[54px] truncate font-mono text-[10px] text-zinc-500">
                      {sc.commit_hash ? sc.commit_hash.slice(0, 6) : sc.id.slice(0, 5)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Triage Breakdown */}
        <div className="rounded-2xl border border-[#222630] bg-[#111318] p-5 lg:col-span-3">
          <h2 className="text-sm font-semibold text-zinc-100">{t.triageBreakdown}</h2>
          <div className="mt-4 space-y-2.5 text-xs">
            {(['OPEN', 'CONFIRMED', 'RESOLVED', 'IGNORED'] as const).map((st) => {
              const val = summary?.by_status?.[st] ?? 0;
              const total = Math.max(summary?.total_findings ?? 0, 1);
              const pct = Math.round((val / total) * 100);
              return (
                <div key={st}>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-zinc-300">{st}</span>
                    <span className="text-zinc-400 tabular-nums">{val}</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#0A0B0E]">
                    <div
                      className={`h-full rounded-full transition-all duration-500 ${
                        st === 'RESOLVED'
                          ? 'bg-emerald-500'
                          : st === 'CONFIRMED'
                            ? 'bg-[#F05032]'
                            : st === 'OPEN'
                              ? 'bg-zinc-400'
                              : 'bg-zinc-600'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Kyntra-style Tabbed Scans Panel with Search, CTA & Row Action Dropdown */}
      <div className="overflow-hidden rounded-2xl border border-[#222630] bg-[#111318]">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#222630] px-5 py-4">
          <div className="flex items-center gap-1 rounded-xl border border-[#222630] bg-[#0A0B0E] p-1">
            {(
              [
                ['ALL', lang === 'ru' ? 'Все сканы' : 'All Scans'],
                ['COMPLETED', lang === 'ru' ? 'Завершённые' : 'Completed'],
                ['PARTIAL', lang === 'ru' ? 'Частичные / Ошибки' : 'Partial / Issues'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setScanTab(key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                  scanTab === key ? 'bg-[#1A1E28] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative w-52">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
                aria-hidden="true"
              />
              <input
                type="search"
                value={scanSearch}
                onChange={(e) => setScanSearch(e.target.value)}
                placeholder={lang === 'ru' ? 'Проект или коммит...' : 'Filter scans...'}
                className="w-full pl-9 pr-3 py-1.5 text-xs placeholder:text-zinc-500"
              />
            </div>

            <button
              type="button"
              onClick={onOpenNewScan}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#DC4225]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{t.newScan}</span>
            </button>
          </div>
        </div>

        {!summary || filteredScans.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <Terminal className="h-8 w-8 text-zinc-600" />
            <p className="mt-3 text-sm font-medium text-zinc-200">
              {lang === 'ru' ? 'Сканирования не найдены' : 'No matching scans'}
            </p>
            <button
              type="button"
              onClick={onOpenNewScan}
              className="mt-4 rounded-lg bg-[#F05032] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#DC4225]"
            >
              {t.newScan}
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#222630] bg-[#0D0F14] text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <th className="px-5 py-3">Project</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Commit</th>
                  <th className="px-4 py-3">Severities</th>
                  <th className="px-4 py-3">Analyzers</th>
                  <th className="px-4 py-3">Date</th>
                  <th className="px-5 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222630]">
                {filteredScans.map((scan) => (
                  <tr
                    key={scan.id}
                    onClick={() => onSelectScan(scan.id)}
                    className="cursor-pointer transition hover:bg-[#161921]"
                  >
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectProject(scan.project_id);
                        }}
                        className="font-medium text-zinc-100 hover:text-[#F05032]"
                      >
                        {scan.project_name || scan.project_id.slice(0, 8)}
                      </button>
                      <p className="font-mono text-[11px] text-zinc-500">{scan.id.slice(0, 8)}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <ScanStatusBadge status={scan.status} />
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-zinc-400">
                      {scan.commit_hash ? scan.commit_hash.slice(0, 8) : '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                        <span className="text-red-400">{scan.severity_counts.CRITICAL}C</span>
                        <span className="text-orange-400">{scan.severity_counts.HIGH}H</span>
                        <span className="text-yellow-300">{scan.severity_counts.MEDIUM}M</span>
                        <span className="text-blue-400">{scan.severity_counts.LOW}L</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {scan.tools.map((tool) => (
                          <span
                            key={tool.id}
                            className={`rounded border px-1.5 py-0.5 font-mono text-[11px] ${
                              tool.status === 'COMPLETED'
                                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
                                : 'border-red-500/25 bg-red-500/10 text-red-400'
                            }`}
                          >
                            {tool.tool_name}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-zinc-400 tabular-nums">
                      {new Date(scan.started_at).toLocaleDateString()}
                    </td>
                    <td className="relative px-5 py-3.5 text-right">
                      <button
                        type="button"
                        aria-label="Scan actions"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId((cur) => (cur === scan.id ? null : scan.id));
                        }}
                        className="rounded-lg border border-[#222630] bg-[#0A0B0E] p-1.5 text-zinc-400 hover:border-zinc-600 hover:text-zinc-100"
                      >
                        <MoreHorizontal className="h-4 w-4" />
                      </button>

                      {openMenuId === scan.id ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="vg-modal-enter absolute right-5 top-12 z-20 w-44 rounded-xl border border-[#282D3A] bg-[#141720] p-1.5 text-left text-xs shadow-2xl"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectScan(scan.id)}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-zinc-200 hover:bg-[#1C202B]"
                          >
                            <span>{lang === 'ru' ? 'Открыть скан' : 'View Scan'}</span>
                            <ExternalLink className="h-3.5 w-3.5 text-zinc-400" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleExportSarif(scan, e)}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-zinc-200 hover:bg-[#1C202B]"
                          >
                            <span>Export SARIF</span>
                            <Download className="h-3.5 w-3.5 text-zinc-400" />
                          </button>
                        </div>
                      ) : null}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {summary && summary.open_findings > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#F05032]/25 bg-[#F05032]/5 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <ShieldAlert className="h-5 w-5 text-[#F05032]" />
            <p className="text-sm text-zinc-200">
              <strong className="tabular-nums">{summary.open_findings}</strong> {t.activeAlert}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('findings')}
            className="rounded-lg bg-[#F05032] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#DC4225]"
          >
            {t.reviewFindings}
          </button>
        </div>
      ) : null}
    </div>
  );
};
