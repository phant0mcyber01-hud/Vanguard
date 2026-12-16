import React, { useEffect, useState } from 'react';
import {
  ArrowUpRight,
  Code2,
  Download,
  ExternalLink,
  HardDrive,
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
      <span className="rounded bg-[#181B24] px-1.5 py-0.5 font-mono text-[10px] text-zinc-400 tabular-nums">
        0
      </span>
    );
  }
  const improved = delta < 0;
  return (
    <span
      className={`rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
        improved ? 'bg-emerald-500/15 text-emerald-400' : 'bg-[#F05032]/15 text-[#FF7A61]'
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
      const text = JSON.stringify(res.content, null, 2);
      if (window.vanguardDesktop?.isDesktop) {
        const saved = await window.vanguardDesktop.saveReport(
          `vanguard-${scan.id.slice(0, 8)}.sarif.json`,
          text,
        );
        if (saved) pushToast(`Saved ${saved}`, 'success');
        return;
      }
      const blob = new Blob([text], { type: 'application/json' });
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

  const crit = summary?.by_severity.CRITICAL ?? 0;
  const high = summary?.by_severity.HIGH ?? 0;
  const med = summary?.by_severity.MEDIUM ?? 0;
  const low = (summary?.by_severity.LOW ?? 0) + (summary?.by_severity.INFO ?? 0);
  const medLow = med + low;

  // Compute live Security Posture Score (0-100)
  const rawScore = Math.max(8, 100 - crit * 20 - high * 9 - med * 4 - low * 1);
  const postureScore = summary && summary.total_scans > 0 ? rawScore : 100;
  const ringCircumference = 2 * Math.PI * 30;
  const ringOffset = ringCircumference - (postureScore / 100) * ringCircumference;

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
    <div className="vg-page-enter space-y-5" onClick={() => setOpenMenuId(null)}>
      {/* Compact Desktop Workbench Header + Direct IDE Launchers */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">{t.title}</h1>
          <p className="mt-0.5 text-xs text-zinc-500">{t.subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('workspace')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#282D3B] bg-[#131620] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-[#F05032]/50 hover:text-white"
          >
            <HardDrive className="h-3.5 w-3.5 text-[#F05032]" />
            <span>{lang === 'ru' ? 'IDE Сканер диска' : 'Workspace IDE'}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('sandbox')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#282D3B] bg-[#131620] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-[#F05032]/50 hover:text-white"
          >
            <Code2 className="h-3.5 w-3.5 text-emerald-400" />
            <span>{lang === 'ru' ? 'Live Песочница' : 'Live Sandbox'}</span>
          </button>

          <button
            type="button"
            onClick={load}
            aria-label={t.refresh}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1D212B] bg-[#101218] px-2.5 py-1.5 text-xs text-zinc-300 transition hover:bg-[#161922]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onOpenNewScan}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm shadow-[#F05032]/25 transition hover:bg-[#DC4225]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{t.newScan}</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      ) : null}

      {/* 5-Column High-Density Telemetry Strip: Radial Posture Gauge + 4 Signature KPIs */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        {/* Radial Posture Score */}
        <div className="vg-panel flex items-center gap-3.5 rounded-xl p-4">
          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
            <svg className="h-16 w-16 -rotate-90" viewBox="0 0 72 72">
              <circle cx="36" cy="36" r="30" stroke="#1B1F2A" strokeWidth="5.5" fill="none" />
              <circle
                cx="36"
                cy="36"
                r="30"
                stroke={postureScore >= 75 ? '#10B981' : postureScore >= 45 ? '#F59E0B' : '#F05032'}
                strokeWidth="5.5"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <span className="absolute font-mono text-sm font-bold text-zinc-100 tabular-nums">
              {postureScore}
            </span>
          </div>
          <div className="min-w-0">
            <p className="font-mono text-[10px] uppercase tracking-wider text-zinc-500">
              {lang === 'ru' ? 'Индекс защиты' : 'Posture Index'}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-zinc-100">
              {postureScore >= 80
                ? 'Hardened'
                : postureScore >= 50
                  ? 'Elevated Risk'
                  : 'Action Required'}
            </p>
            <p className="mt-0.5 font-mono text-[11px] text-zinc-500 tabular-nums">
              {summary?.total_scans ?? 0} {lang === 'ru' ? 'сканов' : 'scans'}
            </p>
          </div>
        </div>

        <div className="vg-panel-interactive rounded-xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">{t.totalFindings}</p>
            <DeltaBadge delta={summary?.deltas?.total ?? 0} />
          </div>
          <p className="mt-2 text-2xl font-bold text-zinc-100 tabular-nums">
            <AnimatedNumber value={summary?.total_findings ?? 0} />
          </p>
          <p className="mt-1.5 text-[11px] text-zinc-500 tabular-nums">
            {summary?.open_findings ?? 0} {t.acrossProjects} {summary?.total_projects ?? 0}
          </p>
        </div>

        <div className="vg-panel-interactive rounded-xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">{t.critical}</p>
            <DeltaBadge delta={summary?.deltas?.critical ?? 0} />
          </div>
          <p className="mt-2 text-2xl font-bold text-red-400 tabular-nums">
            <AnimatedNumber value={crit} />
          </p>
          <p className="mt-1.5 text-[11px] text-zinc-500">{t.immediateAction}</p>
        </div>

        <div className="vg-panel-interactive rounded-xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">{t.high}</p>
            <DeltaBadge delta={summary?.deltas?.high ?? 0} />
          </div>
          <p className="mt-2 text-2xl font-bold text-orange-400 tabular-nums">
            <AnimatedNumber value={high} />
          </p>
          <p className="mt-1.5 text-[11px] text-zinc-500">{t.sprintPriority}</p>
        </div>

        <div className="vg-panel-interactive rounded-xl p-4">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">{t.medLow}</p>
            <DeltaBadge delta={summary?.deltas?.med_low ?? 0} />
          </div>
          <p className="mt-2 text-2xl font-bold text-zinc-100 tabular-nums">
            <AnimatedNumber value={medLow} />
          </p>
          <p className="mt-1.5 font-mono text-[11px] text-zinc-500 tabular-nums">
            {med} med &middot; {low} low
          </p>
        </div>
      </div>

      {/* Telemetry Row: Analyzer Engines + Stacked Scan Histogram + Triage Progress */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        <div className="vg-panel rounded-xl p-4 lg:col-span-5">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
              {t.byAnalyzer}
            </h2>
            <button
              type="button"
              onClick={() => onNavigate('findings')}
              className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100"
            >
              <span>{t.inspectAll}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-3 grid grid-cols-3 gap-2.5">
            {[
              { key: 'semgrep', name: 'Semgrep / AST', role: 'SAST Code' },
              { key: 'trivy', name: 'Trivy / CVE', role: 'SCA & IaC' },
              { key: 'gitleaks', name: 'Gitleaks', role: 'Entropy Secrets' },
            ].map((tool) => {
              const count = summary?.by_tool?.[tool.key] ?? 0;
              return (
                <button
                  key={tool.key}
                  type="button"
                  onClick={() => onNavigate('findings')}
                  className="rounded-lg border border-[#1D212B] bg-[#0B0D12] p-3 text-left transition hover:border-[#F05032]/45"
                >
                  <div className="flex items-center justify-between">
                    <span className="truncate font-mono text-[11px] font-medium text-zinc-200">
                      {tool.name}
                    </span>
                    <span className="ml-1 font-mono text-base font-bold text-zinc-100 tabular-nums">
                      {count}
                    </span>
                  </div>
                  <p className="mt-1 text-[10px] text-zinc-500">{tool.role}</p>
                </button>
              );
            })}
          </div>

          {summary && summary.total_findings > 0 ? (
            <div className="mt-3.5 border-t border-[#1D212B] pt-3">
              <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-[#090A0E]">
                <div
                  className="bg-red-500"
                  style={{ width: `${(crit / summary.total_findings) * 100}%` }}
                />
                <div
                  className="bg-orange-500"
                  style={{ width: `${(high / summary.total_findings) * 100}%` }}
                />
                <div
                  className="bg-yellow-400"
                  style={{ width: `${(med / summary.total_findings) * 100}%` }}
                />
                <div
                  className="bg-blue-500"
                  style={{ width: `${(low / summary.total_findings) * 100}%` }}
                />
              </div>
              <div className="mt-2 flex justify-between font-mono text-[10.5px] text-zinc-500 tabular-nums">
                <span>CRIT {crit}</span>
                <span>HIGH {high}</span>
                <span>MED {med}</span>
                <span>LOW {low}</span>
              </div>
            </div>
          ) : null}
        </div>

        {/* Stacked Bar Scan Telemetry */}
        <div className="vg-panel rounded-xl p-4 lg:col-span-4">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            {t.scanTelemetry}
          </h2>
          {timelineScans.length === 0 ? (
            <p className="mt-8 text-center text-xs text-zinc-500">No scan telemetry yet</p>
          ) : (
            <div className="mt-3 flex h-32 items-end justify-between gap-2 pt-2">
              {timelineScans.map((sc) => {
                const totalH = Math.max((sc.total_findings / maxScanTotal) * 100, 12);
                return (
                  <button
                    key={sc.id}
                    type="button"
                    onClick={() => onSelectScan(sc.id)}
                    title={`${sc.project_name || 'Scan'} (${sc.total_findings} findings)`}
                    className="group flex flex-1 flex-col items-center gap-1"
                  >
                    <span className="font-mono text-[10px] text-zinc-400 group-hover:text-white tabular-nums">
                      {sc.total_findings}
                    </span>
                    <div className="flex h-20 w-full max-w-[24px] items-end rounded bg-[#090A0E] p-0.5">
                      <div
                        className="flex w-full flex-col overflow-hidden rounded-xs transition-opacity group-hover:opacity-90"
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
                    <span className="max-w-[52px] truncate font-mono text-[10px] text-zinc-500">
                      {sc.commit_hash ? sc.commit_hash.slice(0, 6) : sc.id.slice(0, 5)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Triage Breakdown */}
        <div className="vg-panel rounded-xl p-4 lg:col-span-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            {t.triageBreakdown}
          </h2>
          <div className="mt-3.5 space-y-2.5 text-xs">
            {(['OPEN', 'CONFIRMED', 'RESOLVED', 'IGNORED'] as const).map((st) => {
              const val = summary?.by_status?.[st] ?? 0;
              const total = Math.max(summary?.total_findings ?? 0, 1);
              const pct = Math.round((val / total) * 100);
              return (
                <div key={st}>
                  <div className="flex items-center justify-between font-mono text-[11px]">
                    <span className="text-zinc-300">{st}</span>
                    <span className="text-zinc-400 tabular-nums">{val}</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#090A0E]">
                    <div
                      className={`h-full rounded-full ${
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

      {/* Tabbed Recent Scans Panel */}
      <div className="vg-panel overflow-hidden rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1D212B] bg-[#0C0E13] px-4 py-3">
          <div className="flex items-center gap-1 rounded-lg border border-[#1D212B] bg-[#08090C] p-0.5">
            {(
              [
                ['ALL', lang === 'ru' ? 'Все сканы' : 'All Scans'],
                ['COMPLETED', lang === 'ru' ? 'Завершённые' : 'Completed'],
                ['PARTIAL', lang === 'ru' ? 'Частичные' : 'Partial'],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setScanTab(key)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium transition ${
                  scanTab === key ? 'bg-[#181C26] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative w-52">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
                aria-hidden="true"
              />
              <input
                type="search"
                value={scanSearch}
                onChange={(e) => setScanSearch(e.target.value)}
                placeholder={lang === 'ru' ? 'Проект или коммит…' : 'Filter scans…'}
                className="h-7 w-full bg-[#08090C] pl-8 pr-2.5 py-0 text-xs placeholder:text-zinc-500"
              />
            </div>

            <button
              type="button"
              onClick={() => onNavigate('workspace')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#DC4225]"
            >
              <HardDrive className="h-3.5 w-3.5" />
              <span>{lang === 'ru' ? 'Скан папки' : 'Scan Folder'}</span>
            </button>
          </div>
        </div>

        {!summary || filteredScans.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-10 text-center">
            <Terminal className="h-7 w-7 text-zinc-600" />
            <p className="mt-2 text-xs font-medium text-zinc-300">
              {lang === 'ru' ? 'Сканирования не найдены' : 'No matching scans'}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#1D212B] bg-[#0B0D12] font-mono text-[10.5px] uppercase tracking-wider text-zinc-500">
                  <th className="px-4 py-2.5">Project</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5">Commit</th>
                  <th className="px-3 py-2.5">Severities</th>
                  <th className="px-3 py-2.5">Engines</th>
                  <th className="px-3 py-2.5">Date</th>
                  <th className="px-4 py-2.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171A23]">
                {filteredScans.map((scan) => (
                  <tr
                    key={scan.id}
                    onClick={() => onSelectScan(scan.id)}
                    className="cursor-pointer transition hover:bg-[#141720]"
                  >
                    <td className="px-4 py-2.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectProject(scan.project_id);
                        }}
                        className="text-[13px] font-medium text-zinc-100 hover:text-[#F05032]"
                      >
                        {scan.project_name || scan.project_id.slice(0, 8)}
                      </button>
                      <p className="font-mono text-[10.5px] text-zinc-500">{scan.id.slice(0, 8)}</p>
                    </td>
                    <td className="px-3 py-2.5">
                      <ScanStatusBadge status={scan.status} />
                    </td>
                    <td className="px-3 py-2.5 font-mono text-zinc-400">
                      {scan.commit_hash ? scan.commit_hash.slice(0, 8) : 'local'}
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex items-center gap-2 font-mono tabular-nums">
                        <span className="text-red-400">{scan.severity_counts.CRITICAL}C</span>
                        <span className="text-orange-400">{scan.severity_counts.HIGH}H</span>
                        <span className="text-yellow-300">{scan.severity_counts.MEDIUM}M</span>
                        <span className="text-blue-400">{scan.severity_counts.LOW}L</span>
                      </div>
                    </td>
                    <td className="px-3 py-2.5">
                      <div className="flex flex-wrap gap-1">
                        {scan.tools.map((tool) => (
                          <span
                            key={tool.id}
                            className={`rounded border px-1.5 py-0.5 font-mono text-[10.5px] ${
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
                    <td className="px-3 py-2.5 font-mono text-zinc-400 tabular-nums">
                      {new Date(scan.started_at).toLocaleDateString()}
                    </td>
                    <td className="relative px-4 py-2.5 text-right">
                      <button
                        type="button"
                        aria-label="Scan actions"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId((cur) => (cur === scan.id ? null : scan.id));
                        }}
                        className="rounded-md border border-[#1D212B] bg-[#090A0E] p-1 text-zinc-400 hover:border-zinc-600 hover:text-zinc-100"
                      >
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </button>

                      {openMenuId === scan.id ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="vg-modal-enter absolute right-4 top-10 z-20 w-44 rounded-xl border border-[#282D3A] bg-[#141720] p-1.5 text-left text-xs shadow-2xl"
                        >
                          <button
                            type="button"
                            onClick={() => onSelectScan(scan.id)}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-zinc-200 hover:bg-[#1C202B]"
                          >
                            <span>{lang === 'ru' ? 'Открыть скан' : 'View Scan'}</span>
                            <ExternalLink className="h-3.5 w-3.5 text-zinc-400" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleExportSarif(scan, e)}
                            className="flex w-full items-center justify-between rounded-lg px-2.5 py-1.5 text-zinc-200 hover:bg-[#1C202B]"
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
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F05032]/25 bg-[#F05032]/6 px-4 py-3">
          <div className="flex items-center gap-2.5">
            <ShieldAlert className="h-4 w-4 text-[#F05032]" />
            <p className="text-xs text-zinc-200">
              <strong className="tabular-nums">{summary.open_findings}</strong> {t.activeAlert}
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('findings')}
            className="rounded-md bg-[#F05032] px-3 py-1 text-xs font-semibold text-white hover:bg-[#DC4225]"
          >
            {t.reviewFindings}
          </button>
        </div>
      ) : null}
    </div>
  );
};
