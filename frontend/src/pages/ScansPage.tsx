import React, { useEffect, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
  FileCode,
  FileJson,
  FileText,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import type { Finding, Scan } from '../types';
import type { Lang } from '../i18n/translations';
import { SeverityBadge } from '../components/SeverityBadge';
import { ScanStatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import {
  computeScanScore,
  downloadScanReport,
  formatProjectLabel,
  parseFindingDetails,
} from '../utils/reportHelpers';

interface ScansPageProps {
  onSelectScan: (scanId: string) => void;
  onOpenFullReport?: (scanId: string) => void;
  lang?: Lang;
}

const STATUS_TABS = ['', 'COMPLETED', 'PARTIAL', 'FAILED', 'RUNNING'] as const;

const SEV_ORDER: Record<string, number> = {
  CRITICAL: 0,
  HIGH: 1,
  MEDIUM: 2,
  LOW: 3,
  INFO: 4,
  UNKNOWN: 5,
};

export const ScansPage: React.FC<ScansPageProps> = ({
  onSelectScan,
  onOpenFullReport,
  lang = 'ru',
}) => {
  const { pushToast } = useToast();
  const [scans, setScans] = useState<Scan[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [exportingKey, setExportingKey] = useState<string | null>(null);

  // Inline expandable report state
  const [expandedScanId, setExpandedScanId] = useState<string | null>(null);
  const [findingsByScan, setFindingsByScan] = useState<Record<string, Finding[]>>({});
  const [loadingFindingsId, setLoadingFindingsId] = useState<string | null>(null);

  const load = async (st?: string) => {
    setLoading(true);
    try {
      const data = await api.listScans({ status: st || undefined });
      setScans(data);
      // Auto-expand the most recent scan if nothing is expanded yet so reports are immediately visible
      if (data.length > 0 && !expandedScanId) {
        void toggleExpandReport(data[0].id, true);
      }
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(statusFilter);
  }, [statusFilter]);

  const toggleExpandReport = async (scanId: string, forceOpen = false) => {
    if (!forceOpen && expandedScanId === scanId) {
      setExpandedScanId(null);
      return;
    }
    setExpandedScanId(scanId);
    if (findingsByScan[scanId]) return;

    setLoadingFindingsId(scanId);
    try {
      const res = await api.listFindings({ scanId, page: 1, pageSize: 50 });
      const sorted = [...res.items].sort(
        (a, b) => (SEV_ORDER[a.severity] ?? 9) - (SEV_ORDER[b.severity] ?? 9),
      );
      setFindingsByScan((prev) => ({ ...prev, [scanId]: sorted }));
    } catch {
      setFindingsByScan((prev) => ({ ...prev, [scanId]: [] }));
    } finally {
      setLoadingFindingsId((curr) => (curr === scanId ? null : curr));
    }
  };

  const handleQuickExport = async (
    scan: Scan,
    format: 'html' | 'sarif' | 'json',
    e: React.MouseEvent,
  ) => {
    e.stopPropagation();
    const key = `${scan.id}:${format}`;
    setExportingKey(key);
    try {
      const msg = await downloadScanReport(scan, format, lang);
      if (msg) pushToast(msg, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Report export failed', 'error');
    } finally {
      setExportingKey(null);
    }
  };

  const handleDelete = async (scan: Scan, e: React.MouseEvent) => {
    e.stopPropagation();
    const label = `${formatProjectLabel(scan.project_name)} (#${scan.id.slice(0, 8)})`;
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
      if (expandedScanId === scan.id) setExpandedScanId(null);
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
            {lang === 'ru' ? 'История проверок и отчёты' : 'Audit History & Reports'}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            {lang === 'ru'
              ? 'Нажмите на любую проверку, чтобы развернуть понятный отчёт с выводами, сценариями атак и выгрузкой HTML / JSON / SARIF.'
              : 'Click any audit to expand its visual security report, attack scenarios, and one-click HTML / JSON / SARIF export.'}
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
                  <th className="px-4 py-3 font-medium">
                    {lang === 'ru' ? 'Оценка и статус' : 'Score & Status'}
                  </th>
                  <th className="px-4 py-3 font-medium">
                    {lang === 'ru' ? 'Ветка / Коммит' : 'Branch & Commit'}
                  </th>
                  <th className="px-4 py-3 font-medium">
                    {lang === 'ru' ? 'Уровни риска' : 'Severity Breakdown'}
                  </th>
                  <th className="px-4 py-3 font-medium">{lang === 'ru' ? 'Дата' : 'Date'}</th>
                  <th className="px-4 py-3 text-right font-medium">
                    {lang === 'ru' ? 'Отчёт и действия' : 'Report & Actions'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#171A23]">
                {scans.map((s) => {
                  const summary = computeScanScore(s, lang);
                  const isExpanded = expandedScanId === s.id;
                  const findings = findingsByScan[s.id] || [];
                  const isLoadingFindings = loadingFindingsId === s.id;
                  const displayName = formatProjectLabel(s.project_name);

                  return (
                    <React.Fragment key={s.id}>
                      <tr
                        onClick={() => void toggleExpandReport(s.id)}
                        className={`cursor-pointer transition ${
                          isExpanded ? 'bg-[#141824]' : 'hover:bg-[#131722]'
                        }`}
                      >
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-2">
                            <span className="text-zinc-500">
                              {isExpanded ? (
                                <ChevronDown className="h-4 w-4 text-[#F05032]" />
                              ) : (
                                <ChevronRight className="h-4 w-4" />
                              )}
                            </span>
                            <div>
                              <p className="font-medium text-zinc-100">{displayName}</p>
                              <p className="font-mono text-[11px] text-zinc-500">
                                #{s.id.slice(0, 8)} · {summary.shortVerdict}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className={`inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-mono text-[11px] font-semibold tabular-nums ${summary.badgeClass}`}
                            >
                              <span>{summary.grade}</span>
                              <span className="opacity-80">{summary.score}/100</span>
                            </span>
                            <ScanStatusBadge status={s.status} />
                          </div>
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
                              {summary.crit}C
                            </span>
                            <span className="rounded bg-orange-500/15 px-1.5 py-0.5 text-orange-400">
                              {summary.high}H
                            </span>
                            <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-amber-300">
                              {summary.med}M
                            </span>
                            <span className="rounded bg-blue-500/15 px-1.5 py-0.5 text-blue-400">
                              {summary.low}L
                            </span>
                          </div>
                        </td>
                        <td className="px-4 py-3 font-mono text-zinc-400 tabular-nums">
                          {new Date(s.started_at).toLocaleString()}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void toggleExpandReport(s.id);
                              }}
                              className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-[11px] font-medium transition ${
                                isExpanded
                                  ? 'bg-[#F05032] text-white'
                                  : 'border border-[#F05032]/40 bg-[#F05032]/15 text-[#FF8A75] hover:bg-[#F05032] hover:text-white'
                              }`}
                            >
                              <FileText className="h-3.5 w-3.5" />
                              <span>
                                {isExpanded
                                  ? lang === 'ru'
                                    ? 'Скрыть отчёт'
                                    : 'Hide Report'
                                  : lang === 'ru'
                                    ? 'Отчёт'
                                    : 'Report'}
                              </span>
                            </button>

                            <button
                              type="button"
                              disabled={exportingKey === `${s.id}:html`}
                              onClick={(e) => void handleQuickExport(s, 'html', e)}
                              title={
                                lang === 'ru'
                                  ? 'Скачать понятный HTML-отчёт'
                                  : 'Download readable HTML report'
                              }
                              className="inline-flex items-center gap-1 rounded-md border border-[#242936] bg-[#131620] px-2 py-1 font-mono text-[11px] text-zinc-200 transition hover:border-zinc-500 disabled:opacity-40"
                            >
                              <span>{exportingKey === `${s.id}:html` ? '…' : 'HTML'}</span>
                            </button>

                            <button
                              type="button"
                              disabled={deletingId === s.id}
                              onClick={(e) => void handleDelete(s, e)}
                              aria-label={lang === 'ru' ? 'Удалить аудит' : 'Delete audit'}
                              title={lang === 'ru' ? 'Удалить аудит' : 'Delete audit'}
                              className="inline-flex items-center gap-1 rounded-md border border-red-500/25 bg-red-500/10 px-2 py-1 text-[11px] font-medium text-red-400 transition hover:bg-red-500/20 disabled:opacity-40"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>

                      {/* Inline Clear Visual Report right inside Audit History */}
                      {isExpanded ? (
                        <tr className="bg-[#0B0D12]">
                          <td colSpan={6} className="px-5 py-5">
                            <div className="space-y-4 rounded-xl border border-[#1E222D] bg-[#101218] p-5">
                              {/* Executive Verdict Header */}
                              <div className="flex flex-wrap items-start justify-between gap-4 border-b border-[#1D212B] pb-4">
                                <div className="flex items-start gap-3">
                                  <div
                                    className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border font-mono text-lg font-bold ${summary.badgeClass}`}
                                  >
                                    {summary.grade}
                                  </div>
                                  <div className="max-w-2xl">
                                    <div className="flex flex-wrap items-center gap-2">
                                      <h3 className="text-sm font-semibold text-zinc-100">
                                        {summary.verdictTitle}
                                      </h3>
                                      <span className="font-mono text-[11px] text-zinc-500">
                                        {lang === 'ru'
                                          ? `Индекс безопасности: ${summary.score}/100`
                                          : `Security score: ${summary.score}/100`}
                                      </span>
                                    </div>
                                    <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                                      {summary.verdictBody}
                                    </p>
                                  </div>
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                  <button
                                    type="button"
                                    disabled={Boolean(exportingKey)}
                                    onClick={(e) => void handleQuickExport(s, 'html', e)}
                                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#DC4225] disabled:opacity-50"
                                  >
                                    <FileText className="h-3.5 w-3.5" />
                                    <span>
                                      {lang === 'ru' ? 'Скачать HTML-отчёт' : 'Download HTML'}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={Boolean(exportingKey)}
                                    onClick={(e) => void handleQuickExport(s, 'sarif', e)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#242936] bg-[#131620] px-2.5 py-1.5 text-xs text-zinc-200 hover:border-zinc-500"
                                  >
                                    <FileCode className="h-3.5 w-3.5 text-zinc-400" />
                                    <span>SARIF</span>
                                  </button>
                                  <button
                                    type="button"
                                    disabled={Boolean(exportingKey)}
                                    onClick={(e) => void handleQuickExport(s, 'json', e)}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#242936] bg-[#131620] px-2.5 py-1.5 text-xs text-zinc-200 hover:border-zinc-500"
                                  >
                                    <FileJson className="h-3.5 w-3.5 text-zinc-400" />
                                    <span>JSON</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (onOpenFullReport) {
                                        onOpenFullReport(s.id);
                                      } else {
                                        onSelectScan(s.id);
                                      }
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#242936] bg-[#131620] px-2.5 py-1.5 text-xs text-zinc-200 hover:border-[#F05032]/50 hover:text-white"
                                  >
                                    <ExternalLink className="h-3.5 w-3.5 text-zinc-400" />
                                    <span>
                                      {lang === 'ru' ? 'Полный отчёт' : 'Full Report'}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      onSelectScan(s.id);
                                    }}
                                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#242936] bg-[#131620] px-2.5 py-1.5 text-xs text-zinc-300 hover:border-zinc-500 hover:text-white"
                                  >
                                    <span>
                                      {lang === 'ru' ? 'Триаж находок' : 'Triage Findings'}
                                    </span>
                                  </button>
                                </div>
                              </div>

                              {/* Findings Breakdown right inside the inline report */}
                              {isLoadingFindings ? (
                                <div className="py-4 text-center text-xs text-zinc-500">
                                  {lang === 'ru'
                                    ? 'Формирование отчёта по находкам…'
                                    : 'Loading audit findings…'}
                                </div>
                              ) : findings.length === 0 ? (
                                <div className="flex items-center gap-2.5 rounded-lg border border-emerald-500/25 bg-emerald-500/5 px-4 py-3 text-xs text-emerald-300">
                                  <ShieldCheck className="h-4 w-4 shrink-0" />
                                  <span>
                                    {lang === 'ru'
                                      ? 'Уязвимостей, утечек секретов и опасных конфигураций в этом аудите не обнаружено.'
                                      : 'No vulnerabilities, secrets, or misconfigurations found in this audit.'}
                                  </span>
                                </div>
                              ) : (
                                <div className="space-y-2.5">
                                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-zinc-500">
                                    <span>
                                      {lang === 'ru'
                                        ? `Что обнаружено (${findings.length})`
                                        : `Detected findings (${findings.length})`}
                                    </span>
                                    <span>
                                      {lang === 'ru'
                                        ? 'Показаны причины, сценарий атаки и рекомендация'
                                        : 'Showing root cause, attack scenario & fix'}
                                    </span>
                                  </div>

                                  {findings.slice(0, 8).map((f) => {
                                    const parsed = parseFindingDetails(f.description);
                                    const owasp = parsed.owasp;
                                    const attackScenario = parsed.attackScenario;

                                    return (
                                      <div
                                        key={f.id}
                                        className="rounded-lg border border-[#1E222D] bg-[#0B0D12] p-3.5"
                                      >
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                          <div className="flex flex-wrap items-center gap-2">
                                            <SeverityBadge severity={f.severity} />
                                            <span className="text-xs font-semibold text-zinc-100">
                                              {f.title}
                                            </span>
                                            {owasp ? (
                                              <span className="rounded border border-[#F05032]/30 bg-[#F05032]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#FF8A75]">
                                                {owasp}
                                              </span>
                                            ) : null}
                                          </div>
                                          <span className="font-mono text-[11px] text-zinc-400">
                                            {f.file_path}
                                            {f.line_start ? `:${f.line_start}` : ''}
                                          </span>
                                        </div>

                                        {parsed.summary ? (
                                          <p className="mt-2 whitespace-pre-line text-xs leading-relaxed text-zinc-300">
                                            {parsed.summary}
                                          </p>
                                        ) : null}

                                        {attackScenario ? (
                                          <div className="mt-2 flex items-start gap-2 rounded-md border border-orange-500/20 bg-orange-500/5 px-3 py-2 text-[11px] leading-relaxed text-orange-200/90">
                                            <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-400" />
                                            <div>
                                              <span className="font-semibold text-orange-300">
                                                {lang === 'ru'
                                                  ? 'Сценарий атаки: '
                                                  : 'Attack scenario: '}
                                              </span>
                                              <span>{attackScenario}</span>
                                            </div>
                                          </div>
                                        ) : null}

                                        {f.recommendation ? (
                                          <div className="mt-2 flex items-start gap-2 rounded-md border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-[11px] leading-relaxed text-emerald-200/90">
                                            <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                                            <div>
                                              <span className="font-semibold text-emerald-300">
                                                {lang === 'ru'
                                                  ? 'Как исправить: '
                                                  : 'How to fix: '}
                                              </span>
                                              <span>{f.recommendation}</span>
                                            </div>
                                          </div>
                                        ) : null}
                                      </div>
                                    );
                                  })}

                                  {findings.length > 8 ? (
                                    <div className="pt-1 text-center">
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (onOpenFullReport) {
                                            onOpenFullReport(s.id);
                                          } else {
                                            onSelectScan(s.id);
                                          }
                                        }}
                                        className="text-xs font-medium text-[#F05032] hover:underline"
                                      >
                                        {lang === 'ru'
                                          ? `Показать все ${findings.length} находок в полном отчёте →`
                                          : `View all ${findings.length} findings in full report →`}
                                      </button>
                                    </div>
                                  ) : null}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      ) : null}
                    </React.Fragment>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
