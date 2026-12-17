import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowUpRight,
  Code2,
  Download,
  ExternalLink,
  FolderCode,
  MoreHorizontal,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  Trash2,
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

const DeltaPill: React.FC<{ delta: number; lang: Lang }> = ({ delta, lang }) => {
  if (delta === 0) {
    return (
      <span className="rounded bg-[#171A24] px-2 py-0.5 text-[10px] font-medium text-zinc-500">
        {lang === 'ru' ? 'без изм.' : 'no change'}
      </span>
    );
  }
  const improved = delta < 0;
  return (
    <span
      className={`rounded px-2 py-0.5 font-mono text-[10px] font-semibold tabular-nums ${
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
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);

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

  const handleExportReport = async (scan: Scan, format: 'html' | 'sarif', e: React.MouseEvent) => {
    e.stopPropagation();
    setOpenMenuId(null);
    try {
      const res = await api.exportReport(scan.id, format);
      const isHtml = format === 'html';
      const text = isHtml
        ? String((res.content as { html?: string })?.html || '')
        : JSON.stringify(res.content, null, 2);
      const ext = isHtml ? 'html' : 'sarif.json';
      const filename = `vanguard-${scan.id.slice(0, 8)}.${ext}`;

      if (window.vanguardDesktop?.isDesktop) {
        const saved = await window.vanguardDesktop.saveReport(filename, text);
        if (saved) pushToast(`Saved ${saved}`, 'success');
        return;
      }
      const blob = new Blob([text], {
        type: isHtml ? 'text/html;charset=utf-8' : 'application/json',
      });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      pushToast(`${filename} downloaded`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Export failed', 'error');
    }
  };

  const handleDeleteScan = async (scan: Scan, e: React.MouseEvent) => {
    e.stopPropagation();
    setOpenMenuId(null);
    const label = `${scan.project_name || 'Project'} (#${scan.id.slice(0, 8)})`;
    const ok = window.confirm(
      lang === 'ru'
        ? `Удалить аудит ${label} и все связанные с ним находки и отчёты?`
        : `Delete audit ${label} and all associated findings and reports?`,
    );
    if (!ok) return;
    try {
      await api.deleteScan(scan.id);
      pushToast(
        lang === 'ru' ? `Аудит ${label} удалён` : `Deleted audit ${label}`,
        'success',
      );
      await load();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const crit = summary?.by_severity.CRITICAL ?? 0;
  const high = summary?.by_severity.HIGH ?? 0;
  const med = summary?.by_severity.MEDIUM ?? 0;
  const low = (summary?.by_severity.LOW ?? 0) + (summary?.by_severity.INFO ?? 0);
  const medLow = med + low;
  const totalFindings = summary?.total_findings ?? 0;

  // Posture Index & Grade
  const rawScore = Math.max(8, 100 - crit * 18 - high * 8 - med * 3 - low * 1);
  const postureScore = summary && summary.total_scans > 0 ? rawScore : 100;
  const grade =
    postureScore >= 92
      ? 'A'
      : postureScore >= 78
        ? 'B'
        : postureScore >= 58
          ? 'C'
          : postureScore >= 35
            ? 'D'
            : 'F';
  const ringCircumference = 2 * Math.PI * 30;
  const ringOffset = ringCircumference - (postureScore / 100) * ringCircumference;

  const postureText =
    summary && summary.total_scans === 0
      ? lang === 'ru'
        ? 'Нет проверок'
        : 'No scans yet'
      : postureScore >= 80
        ? lang === 'ru'
          ? 'Хороший уровень'
          : 'Healthy Posture'
        : postureScore >= 50
          ? lang === 'ru'
            ? 'Средний риск'
            : 'Moderate Risk'
          : lang === 'ru'
            ? 'Требует исправлений'
            : 'Action Required';

  // Multi-segment SVG Donut arcs for Severity Distribution
  const donutSegments = useMemo(() => {
    const r = 42;
    const c = 2 * Math.PI * r;
    const items = [
      { key: 'CRITICAL', count: crit, color: '#EF4444', label: lang === 'ru' ? 'Критические' : 'Critical' },
      { key: 'HIGH', count: high, color: '#F97316', label: lang === 'ru' ? 'Высокие' : 'High' },
      { key: 'MEDIUM', count: med, color: '#EAB308', label: lang === 'ru' ? 'Средние' : 'Medium' },
      { key: 'LOW', count: low, color: '#3B82F6', label: lang === 'ru' ? 'Низкие' : 'Low' },
    ];
    const sum = Math.max(
      items.reduce((acc, i) => acc + i.count, 0),
      1,
    );
    let offset = 0;
    return {
      circumference: c,
      hasData: crit + high + med + low > 0,
      arcs: items.map((item) => {
        const len = (item.count / sum) * c;
        const seg = { ...item, len, offset, pct: Math.round((item.count / sum) * 100) };
        offset += len;
        return seg;
      }),
    };
  }, [crit, high, med, low, lang]);

  // Smooth Area & Stacked Point Trend Chart Data (up to 8 latest scans chronological)
  const chartData = useMemo(() => {
    const scans = [...(summary?.recent_scans || [])].slice(0, 8).reverse();
    const maxVal = Math.max(...scans.map((s) => s.total_findings), 4);
    const width = 480;
    const height = 165;
    const padX = 28;
    const padTop = 18;
    const padBottom = 28;
    const plotW = width - padX * 2;
    const plotH = height - padTop - padBottom;

    const pts = scans.map((s, idx) => {
      const x =
        scans.length === 1
          ? width / 2
          : padX + (idx / Math.max(scans.length - 1, 1)) * plotW;
      const y = padTop + plotH - (s.total_findings / maxVal) * plotH;
      return { x, y, scan: s };
    });

    let linePath = '';
    let areaPath = '';
    if (pts.length === 1) {
      linePath = `M ${padX} ${pts[0].y} L ${width - padX} ${pts[0].y}`;
      areaPath = `M ${padX} ${padTop + plotH} L ${padX} ${pts[0].y} L ${width - padX} ${pts[0].y} L ${width - padX} ${padTop + plotH} Z`;
    } else if (pts.length > 1) {
      linePath = pts.reduce((acc, p, i) => {
        if (i === 0) return `M ${p.x} ${p.y}`;
        const prev = pts[i - 1];
        const cx = (prev.x + p.x) / 2;
        return `${acc} C ${cx} ${prev.y}, ${cx} ${p.y}, ${p.x} ${p.y}`;
      }, '');
      areaPath = `${linePath} L ${pts[pts.length - 1].x} ${padTop + plotH} L ${pts[0].x} ${padTop + plotH} Z`;
    }

    return { scans, pts, maxVal, width, height, padX, padTop, plotH, linePath, areaPath };
  }, [summary]);

  // Triage / Remediation Progress
  const statusCounts = {
    open: summary?.by_status?.OPEN ?? 0,
    confirmed: summary?.by_status?.CONFIRMED ?? 0,
    resolved: summary?.by_status?.RESOLVED ?? 0,
    ignored: summary?.by_status?.IGNORED ?? 0,
  };
  const totalTracked = Math.max(
    statusCounts.open + statusCounts.confirmed + statusCounts.resolved + statusCounts.ignored,
    1,
  );
  const resolvedPct =
    totalFindings > 0
      ? Math.round(((statusCounts.resolved + statusCounts.ignored) / totalTracked) * 100)
      : 0;

  // Clear human-understandable risk categories (abstracted away from internal tool names)
  const riskCategories = useMemo(() => {
    const codeIssues = summary?.by_tool?.semgrep ?? 0;
    const depAndConfigIssues = summary?.by_tool?.trivy ?? 0;
    const secretLeaks = summary?.by_tool?.gitleaks ?? 0;
    const maxCat = Math.max(codeIssues, depAndConfigIssues, secretLeaks, 1);
    return [
      {
        title: lang === 'ru' ? 'Уязвимости в исходном коде' : 'Source Code Vulnerabilities',
        hint: lang === 'ru' ? 'Инъекции, опасные вызовы, криптография' : 'Injections, unsafe execution, crypto',
        count: codeIssues,
        pct: Math.round((codeIssues / maxCat) * 100),
        color: '#F05032',
      },
      {
        title: lang === 'ru' ? 'Зависимости и конфигурация' : 'Dependencies & Configuration',
        hint: lang === 'ru' ? 'Уязвимые пакеты (CVE), Docker, манифесты' : 'Vulnerable packages (CVE), Docker, IaC',
        count: depAndConfigIssues,
        pct: Math.round((depAndConfigIssues / maxCat) * 100),
        color: '#F97316',
      },
      {
        title: lang === 'ru' ? 'Утечки ключей и секретов' : 'Hardcoded Secrets & Keys',
        hint: lang === 'ru' ? 'Токены API, пароли и приватные ключи' : 'API tokens, passwords, private keys',
        count: secretLeaks,
        pct: Math.round((secretLeaks / maxCat) * 100),
        color: '#EF4444',
      },
    ];
  }, [summary, lang]);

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

  const activePoint =
    hoveredIdx !== null && chartData.pts[hoveredIdx]
      ? chartData.pts[hoveredIdx]
      : chartData.pts[chartData.pts.length - 1] || null;

  return (
    <div className="vg-page-enter space-y-5" onClick={() => setOpenMenuId(null)}>
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            {lang === 'ru' ? 'Обзор безопасности проектов' : 'Security Overview & Analytics'}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            {lang === 'ru'
              ? 'Сводная оценка рисков, динамика проверок и распределение найденных проблем по вашим репозиториям.'
              : 'Consolidated risk score, audit trends, and vulnerability distribution across your repositories.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('workspace')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#242936] bg-[#131620] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-[#F05032]/50 hover:text-white"
          >
            <FolderCode className="h-3.5 w-3.5 text-[#F05032]" />
            <span>{lang === 'ru' ? 'Редактор и сканер' : 'Code Scanner'}</span>
          </button>

          <button
            type="button"
            onClick={() => onNavigate('sandbox')}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#242936] bg-[#131620] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-[#F05032]/50 hover:text-white"
          >
            <Code2 className="h-3.5 w-3.5 text-emerald-400" />
            <span>{lang === 'ru' ? 'Проверка фрагмента' : 'Snippet Check'}</span>
          </button>

          <button
            type="button"
            onClick={load}
            aria-label={t.refresh}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#1E222D] bg-[#101218] px-2.5 py-1.5 text-xs text-zinc-300 transition hover:bg-[#161922]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          </button>

          <button
            type="button"
            onClick={onOpenNewScan}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm shadow-[#F05032]/25 transition hover:bg-[#DC4225]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{lang === 'ru' ? 'Проверить проект' : 'New Audit'}</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-300">
          {error}
        </div>
      ) : null}

      {/* Top KPI Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <div className="vg-panel flex items-center gap-3.5 rounded-xl p-4">
          <div className="relative flex h-16 w-16 shrink-0 items-center justify-center">
            <svg className="h-16 w-16 -rotate-90" viewBox="0 0 72 72">
              <circle cx="36" cy="36" r="30" stroke="#1B1F2A" strokeWidth="6" fill="none" />
              <circle
                cx="36"
                cy="36"
                r="30"
                stroke={postureScore >= 75 ? '#10B981' : postureScore >= 45 ? '#F59E0B' : '#F05032'}
                strokeWidth="6"
                strokeLinecap="round"
                fill="none"
                strokeDasharray={ringCircumference}
                strokeDashoffset={ringOffset}
              />
            </svg>
            <div className="absolute flex flex-col items-center leading-none">
              <span className="font-mono text-sm font-bold text-zinc-100 tabular-nums">
                {postureScore}
              </span>
              <span className="font-mono text-[9px] text-zinc-400">{grade}</span>
            </div>
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-medium text-zinc-400">
              {lang === 'ru' ? 'Оценка защиты' : 'Security Score'}
            </p>
            <p className="mt-0.5 text-sm font-semibold text-zinc-100">{postureText}</p>
            <p className="mt-0.5 font-mono text-[11px] text-zinc-500 tabular-nums">
              {summary?.total_projects ?? 0} {lang === 'ru' ? 'проектов' : 'projects'} &middot;{' '}
              {summary?.total_scans ?? 0} {lang === 'ru' ? 'проверок' : 'scans'}
            </p>
          </div>
        </div>

        <div className="vg-panel-interactive rounded-xl p-4" onClick={() => onNavigate('findings')}>
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">{t.totalFindings}</p>
            <DeltaPill delta={summary?.deltas?.total ?? 0} lang={lang} />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-zinc-100 tabular-nums">
            {totalFindings}
          </p>
          <p className="mt-1.5 text-[11px] text-zinc-500">
            {lang === 'ru'
              ? `Активных к разбору: ${summary?.open_findings ?? 0}`
              : `${summary?.open_findings ?? 0} open issues`}
          </p>
        </div>

        <div className="vg-panel-interactive rounded-xl p-4" onClick={() => onNavigate('findings')}>
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">{t.critical}</p>
            <DeltaPill delta={summary?.deltas?.critical ?? 0} lang={lang} />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-red-400 tabular-nums">{crit}</p>
          <p className="mt-1.5 text-[11px] text-zinc-500">{t.immediateAction}</p>
        </div>

        <div className="vg-panel-interactive rounded-xl p-4" onClick={() => onNavigate('findings')}>
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">{t.high}</p>
            <DeltaPill delta={summary?.deltas?.high ?? 0} lang={lang} />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-orange-400 tabular-nums">{high}</p>
          <p className="mt-1.5 text-[11px] text-zinc-500">{t.sprintPriority}</p>
        </div>

        <div className="vg-panel-interactive rounded-xl p-4" onClick={() => onNavigate('findings')}>
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">{t.medLow}</p>
            <DeltaPill delta={summary?.deltas?.med_low ?? 0} lang={lang} />
          </div>
          <p className="mt-2 font-mono text-2xl font-semibold text-zinc-100 tabular-nums">
            {medLow}
          </p>
          <p className="mt-1.5 font-mono text-[11px] text-zinc-500 tabular-nums">
            {lang === 'ru' ? `${med} сред. · ${low} низк.` : `${med} med · ${low} low`}
          </p>
        </div>
      </div>

      {/* Rich Charts Row: 1) Area Trend Chart 2) Donut + Risk Categories 3) Remediation Progress */}
      <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
        {/* 1. Scan Dynamics Area & Stacked Severity Chart */}
        <div className="vg-panel flex flex-col justify-between rounded-xl p-4 lg:col-span-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                {lang === 'ru' ? 'Динамика найденных проблем' : 'Vulnerability Trend Across Audits'}
              </h2>
              <p className="mt-0.5 text-[11px] text-zinc-500">
                {activePoint
                  ? `${activePoint.scan.project_name || 'Project'} · ${activePoint.scan.total_findings} (${activePoint.scan.severity_counts.CRITICAL}C / ${activePoint.scan.severity_counts.HIGH}H / ${activePoint.scan.severity_counts.MEDIUM}M)`
                  : lang === 'ru'
                    ? 'История последних проверок'
                    : 'Recent scan history'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onNavigate('reports')}
              className="inline-flex items-center gap-1 text-xs text-[#FF8A73] hover:underline"
            >
              <span>{lang === 'ru' ? 'Отчёты' : 'Reports'}</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          {chartData.pts.length === 0 ? (
            <div className="flex h-44 flex-col items-center justify-center text-center text-xs text-zinc-500">
              <p>
                {lang === 'ru'
                  ? 'Запустите первую проверку папки или GitHub-репозитория, чтобы построить график.'
                  : 'Run your first folder or GitHub repository audit to populate the trend chart.'}
              </p>
            </div>
          ) : (
            <div className="mt-3">
              <svg
                viewBox={`0 0 ${chartData.width} ${chartData.height}`}
                className="h-44 w-full overflow-visible"
                role="img"
                aria-label="Scan vulnerability trend chart"
              >
                <defs>
                  <linearGradient id="vgAreaGrad" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#F05032" stopOpacity="0.34" />
                    <stop offset="100%" stopColor="#F05032" stopOpacity="0.01" />
                  </linearGradient>
                </defs>

                {/* Horizontal Gridlines & Y labels */}
                {[0, 0.5, 1].map((ratio) => {
                  const y = chartData.padTop + chartData.plotH * (1 - ratio);
                  const val = Math.round(chartData.maxVal * ratio);
                  return (
                    <g key={ratio}>
                      <line
                        x1={chartData.padX}
                        y1={y}
                        x2={chartData.width - chartData.padX}
                        y2={y}
                        stroke="#1D222F"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={4}
                        y={y + 3}
                        fill="#71717A"
                        fontSize="9.5"
                        fontFamily="var(--font-mono)"
                      >
                        {val}
                      </text>
                    </g>
                  );
                })}

                {/* Smooth Gradient Area & Line */}
                <path d={chartData.areaPath} fill="url(#vgAreaGrad)" />
                <path
                  d={chartData.linePath}
                  fill="none"
                  stroke="#F05032"
                  strokeWidth="2.25"
                  strokeLinecap="round"
                />

                {/* Stacked Severity Pillars + Interactive Points */}
                {chartData.pts.map((pt, idx) => {
                  const isActive = hoveredIdx === idx;
                  const baseBottom = chartData.padTop + chartData.plotH;
                  const barH = Math.max(baseBottom - pt.y, 2);
                  const sTotal = Math.max(pt.scan.total_findings, 1);
                  const cH = (pt.scan.severity_counts.CRITICAL / sTotal) * barH;
                  const hH = (pt.scan.severity_counts.HIGH / sTotal) * barH;
                  const mH = (pt.scan.severity_counts.MEDIUM / sTotal) * barH;
                  const label = (pt.scan.project_name || pt.scan.id).slice(0, 10);

                  return (
                    <g
                      key={pt.scan.id}
                      className="cursor-pointer"
                      onMouseEnter={() => setHoveredIdx(idx)}
                      onMouseLeave={() => setHoveredIdx(null)}
                      onClick={() => onSelectScan(pt.scan.id)}
                    >
                      {/* Subtle stacked severity bar under each point */}
                      <rect
                        x={pt.x - 5}
                        y={baseBottom - cH - hH - mH}
                        width={10}
                        height={mH}
                        rx={1.5}
                        fill="#EAB308"
                        opacity={0.45}
                      />
                      <rect
                        x={pt.x - 5}
                        y={baseBottom - cH - hH}
                        width={10}
                        height={hH}
                        rx={1.5}
                        fill="#F97316"
                        opacity={0.6}
                      />
                      <rect
                        x={pt.x - 5}
                        y={baseBottom - cH}
                        width={10}
                        height={cH}
                        rx={1.5}
                        fill="#EF4444"
                        opacity={0.8}
                      />

                      <circle
                        cx={pt.x}
                        cy={pt.y}
                        r={isActive ? 5.5 : 4}
                        fill="#090A0E"
                        stroke="#F05032"
                        strokeWidth={2.2}
                      />
                      <text
                        x={pt.x}
                        y={pt.y - 8}
                        textAnchor="middle"
                        fill="#E4E4E7"
                        fontSize="9.5"
                        fontFamily="var(--font-mono)"
                      >
                        {pt.scan.total_findings}
                      </text>
                      <text
                        x={pt.x}
                        y={baseBottom + 16}
                        textAnchor="middle"
                        fill={isActive ? '#F4F4F5' : '#71717A'}
                        fontSize="9.5"
                        fontFamily="var(--font-mono)"
                      >
                        {label}
                      </text>
                    </g>
                  );
                })}
              </svg>
            </div>
          )}
        </div>

        {/* 2. Multi-Segment Risk Donut + Human-Readable Risk Categories */}
        <div className="vg-panel flex flex-col justify-between rounded-xl p-4 lg:col-span-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
              {lang === 'ru' ? 'Структура и типы угроз' : 'Risk Distribution & Categories'}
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

          <div className="mt-3 flex items-center gap-4">
            <div className="relative flex h-24 w-24 shrink-0 items-center justify-center">
              <svg viewBox="0 0 100 100" className="h-24 w-24 -rotate-90">
                <circle cx="50" cy="50" r="42" fill="none" stroke="#1A1E29" strokeWidth="10" />
                {donutSegments.hasData
                  ? donutSegments.arcs.map((seg) =>
                      seg.count > 0 ? (
                        <circle
                          key={seg.key}
                          cx="50"
                          cy="50"
                          r="42"
                          fill="none"
                          stroke={seg.color}
                          strokeWidth="10"
                          strokeDasharray={`${seg.len} ${donutSegments.circumference}`}
                          strokeDashoffset={-seg.offset}
                        />
                      ) : null,
                    )
                  : null}
              </svg>
              <div className="absolute text-center leading-tight">
                <span className="block font-mono text-sm font-bold text-zinc-100 tabular-nums">
                  {totalFindings}
                </span>
                <span className="text-[9px] text-zinc-500">
                  {lang === 'ru' ? 'всего' : 'total'}
                </span>
              </div>
            </div>

            <div className="grid flex-1 grid-cols-2 gap-1.5 text-xs">
              {donutSegments.arcs.map((seg) => (
                <div
                  key={seg.key}
                  className="rounded-lg border border-[#1B1F2A] bg-[#0C0E13] px-2.5 py-1.5"
                >
                  <div className="flex items-center gap-1.5">
                    <span
                      className="h-2 w-2 rounded-full"
                      style={{ backgroundColor: seg.color }}
                    />
                    <span className="truncate text-[11px] text-zinc-400">{seg.label}</span>
                  </div>
                  <div className="mt-0.5 flex items-baseline justify-between font-mono tabular-nums">
                    <span className="text-xs font-semibold text-zinc-100">{seg.count}</span>
                    <span className="text-[10px] text-zinc-500">
                      {donutSegments.hasData ? `${seg.pct}%` : '0%'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <div className="mt-3.5 space-y-2 border-t border-[#1A1E29] pt-3">
            {riskCategories.map((cat) => (
              <div key={cat.title}>
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-zinc-200">{cat.title}</span>
                  <span className="font-mono text-xs font-semibold text-zinc-200 tabular-nums">
                    {cat.count}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-[#171A24]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{ width: `${cat.count > 0 ? Math.max(cat.pct, 6) : 0}%`, backgroundColor: cat.color }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* 3. Remediation & Triage Status Funnel */}
        <div className="vg-panel flex flex-col justify-between rounded-xl p-4 lg:col-span-3">
          <div>
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                {lang === 'ru' ? 'Статус устранения' : 'Remediation Status'}
              </h2>
              <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-mono text-[10px] font-semibold text-emerald-400 tabular-nums">
                {resolvedPct}% {lang === 'ru' ? 'закрыто' : 'closed'}
              </span>
            </div>

            <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[#171A24]">
              <div
                className="h-full rounded-full bg-emerald-400 transition-all"
                style={{ width: `${resolvedPct}%` }}
              />
            </div>
          </div>

          <div className="mt-3 space-y-2">
            {[
              {
                label: lang === 'ru' ? 'Открыты (ждут проверки)' : 'Open (Needs review)',
                count: statusCounts.open,
                dot: 'bg-[#F05032]',
              },
              {
                label: lang === 'ru' ? 'Подтверждены (в работе)' : 'Confirmed (In progress)',
                count: statusCounts.confirmed,
                dot: 'bg-amber-400',
              },
              {
                label: lang === 'ru' ? 'Исправлены' : 'Resolved',
                count: statusCounts.resolved,
                dot: 'bg-emerald-400',
              },
              {
                label: lang === 'ru' ? 'Игнорируются (ложные)' : 'Ignored / Accepted',
                count: statusCounts.ignored,
                dot: 'bg-zinc-500',
              },
            ].map((row) => (
              <button
                key={row.label}
                type="button"
                onClick={() => onNavigate('findings')}
                className="flex w-full items-center justify-between rounded-lg border border-[#1A1E29] bg-[#0C0E13] px-3 py-2 text-left text-xs transition hover:border-zinc-600"
              >
                <span className="flex items-center gap-2 text-zinc-300">
                  <span className={`h-2 w-2 rounded-full ${row.dot}`} />
                  <span>{row.label}</span>
                </span>
                <span className="font-mono font-semibold text-zinc-100 tabular-nums">
                  {row.count}
                </span>
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Audits Table */}
      <div className="vg-panel overflow-hidden rounded-xl">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#1D212B] px-4 py-3">
          <div className="inline-flex rounded-lg border border-[#1E222D] bg-[#090B0F] p-0.5 text-xs">
            {(
              [
                ['ALL', t.allScans],
                ['COMPLETED', t.completedTab],
                ['PARTIAL', t.partialTab],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => setScanTab(key)}
                className={`rounded-md px-3 py-1 font-medium transition ${
                  scanTab === key
                    ? 'bg-[#191D28] text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
                aria-hidden="true"
              />
              <input
                type="search"
                value={scanSearch}
                onChange={(e) => setScanSearch(e.target.value)}
                placeholder={lang === 'ru' ? 'Поиск проекта…' : 'Filter audits…'}
                aria-label="Filter audits"
                className="h-8 w-52 rounded-lg border border-[#1E222D] bg-[#090A0E] pl-8 pr-3 text-xs"
              />
            </div>

            <button
              type="button"
              onClick={onOpenNewScan}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#DC4225]"
            >
              <Plus className="h-3.5 w-3.5" />
              <span>{lang === 'ru' ? 'Новый аудит' : 'New Audit'}</span>
            </button>
          </div>
        </div>

        {filteredScans.length === 0 ? (
          <div className="p-10 text-center">
            <ShieldCheck className="mx-auto h-8 w-8 text-zinc-600" />
            <p className="mt-2 text-sm font-medium text-zinc-300">{t.emptyTitle}</p>
            <p className="mt-1 text-xs text-zinc-500">{t.emptyDesc}</p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[#1D212B] bg-[#0B0D12] text-[11px] uppercase tracking-wider text-zinc-500">
                <tr>
                  <th className="px-4 py-2.5 font-medium">{t.colProject}</th>
                  <th className="px-4 py-2.5 font-medium">{t.colStatus}</th>
                  <th className="px-4 py-2.5 font-medium">{t.colCommit}</th>
                  <th className="px-4 py-2.5 font-medium">
                    {lang === 'ru' ? 'Уровни риска' : 'Risk Breakdown'}
                  </th>
                  <th className="px-4 py-2.5 font-medium">{t.colDate}</th>
                  <th className="px-4 py-2.5 text-right font-medium">{t.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171A23]">
                {filteredScans.map((scan) => (
                  <tr
                    key={scan.id}
                    onClick={() => onSelectScan(scan.id)}
                    className="cursor-pointer transition hover:bg-[#131722]"
                  >
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectProject(scan.project_id);
                        }}
                        className="font-medium text-zinc-100 hover:text-[#FF8A73]"
                      >
                        {scan.project_name || 'Project'}
                      </button>
                      <div className="font-mono text-[11px] text-zinc-500">
                        #{scan.id.slice(0, 8)}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <ScanStatusBadge status={scan.status} />
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-400">
                      {scan.commit_hash ? scan.commit_hash.slice(0, 8) : scan.branch || 'local'}
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono text-[11px] tabular-nums">
                        <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-red-400">
                          {scan.severity_counts.CRITICAL} {lang === 'ru' ? 'Крит' : 'Crit'}
                        </span>
                        <span className="rounded bg-orange-500/15 px-1.5 py-0.5 text-orange-400">
                          {scan.severity_counts.HIGH} {lang === 'ru' ? 'Выс' : 'High'}
                        </span>
                        <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                          {scan.severity_counts.MEDIUM} {lang === 'ru' ? 'Сред' : 'Med'}
                        </span>
                        <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-blue-400">
                          {scan.severity_counts.LOW} {lang === 'ru' ? 'Низк' : 'Low'}
                        </span>
                      </div>
                    </td>
                    <td className="px-4 py-3 font-mono text-zinc-400 tabular-nums">
                      {new Date(scan.started_at).toLocaleDateString()}
                    </td>
                    <td className="relative px-4 py-3 text-right">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setOpenMenuId(openMenuId === scan.id ? null : scan.id);
                        }}
                        aria-label="Scan actions"
                        className="rounded-md border border-[#1E222D] bg-[#0C0E13] p-1.5 text-zinc-400 hover:text-zinc-100"
                      >
                        <MoreHorizontal className="h-3.5 w-3.5" />
                      </button>

                      {openMenuId === scan.id ? (
                        <div
                          onClick={(e) => e.stopPropagation()}
                          className="absolute right-4 top-11 z-20 w-48 rounded-lg border border-[#242936] bg-[#12151E] py-1 text-left shadow-xl"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              setOpenMenuId(null);
                              onSelectScan(scan.id);
                            }}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-zinc-200 hover:bg-[#191D28]"
                          >
                            <ExternalLink className="h-3.5 w-3.5 text-zinc-400" />
                            <span>{t.viewScan}</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleExportReport(scan, 'html', e)}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-zinc-200 hover:bg-[#191D28]"
                          >
                            <Download className="h-3.5 w-3.5 text-[#F05032]" />
                            <span>
                              {lang === 'ru' ? 'Скачать понятный HTML' : 'Export Readable HTML'}
                            </span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => handleExportReport(scan, 'sarif', e)}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-zinc-200 hover:bg-[#191D28]"
                          >
                            <Download className="h-3.5 w-3.5 text-zinc-400" />
                            <span>{t.exportSarif}</span>
                          </button>
                          <div className="my-1 border-t border-[#1E222D]" />
                          <button
                            type="button"
                            onClick={(e) => handleDeleteScan(scan, e)}
                            className="flex w-full items-center gap-2 px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/10"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                            <span>{lang === 'ru' ? 'Удалить аудит' : 'Delete audit'}</span>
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

      {/* Actionable Triage Banner */}
      {(summary?.open_findings ?? 0) > 0 ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#F05032]/30 bg-[#F05032]/8 px-4 py-3">
          <div className="flex items-center gap-2.5 text-xs text-zinc-200">
            <ShieldAlert className="h-4 w-4 shrink-0 text-[#F05032]" />
            <span>
              <strong>{summary?.open_findings}</strong> {t.untriagedBanner}
            </span>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('findings')}
            className="rounded-lg bg-[#F05032] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#DC4225]"
          >
            {t.triageNow}
          </button>
        </div>
      ) : null}
    </div>
  );
};
