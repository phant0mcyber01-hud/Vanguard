import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileCode,
  FileCode2,
  FileJson,
  FileText,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import { api } from '../api/client';
import type { Finding, ReportRecord, Scan, Severity } from '../types';
import type { Lang } from '../i18n/translations';
import { SeverityBadge } from '../components/SeverityBadge';
import { ScanStatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import { formatProjectLabel } from '../utils/reportHelpers';

interface ReportsPageProps {
  lang?: Lang;
  initialScanId?: string | null;
}

export const ReportsPage: React.FC<ReportsPageProps> = ({ lang = 'ru', initialScanId = null }) => {
  const { pushToast } = useToast();
  const [scans, setScans] = useState<Scan[]>([]);
  const [history, setHistory] = useState<ReportRecord[]>([]);
  const [selectedScanId, setSelectedScanId] = useState(initialScanId || '');
  const [findings, setFindings] = useState<Finding[]>([]);
  const [loadingFindings, setLoadingFindings] = useState(false);

  const [viewTab, setViewTab] = useState<'visual' | 'raw'>('visual');
  const [sevFilter, setSevFilter] = useState<'ALL' | Severity>('ALL');
  const [rawPreview, setRawPreview] = useState<string | null>(null);
  const [exportingFmt, setExportingFmt] = useState<string | null>(null);

  useEffect(() => {
    if (initialScanId) {
      setSelectedScanId(initialScanId);
    }
  }, [initialScanId]);

  const loadList = async () => {
    const [scanList, reportList] = await Promise.all([api.listScans(), api.listReports()]);
    setScans(scanList);
    setHistory(reportList);
    if (scanList.length > 0 && !selectedScanId && !initialScanId) {
      setSelectedScanId(scanList[0].id);
    }
  };

  useEffect(() => {
    loadList().catch(() => {});
  }, []);

  useEffect(() => {
    if (!selectedScanId) return;
    setLoadingFindings(true);
    setRawPreview(null);
    api
      .listFindings({ scanId: selectedScanId, page: 1, pageSize: 100 })
      .then((res) => setFindings(res.items))
      .catch(() => setFindings([]))
      .finally(() => setLoadingFindings(false));
  }, [selectedScanId]);

  const activeScan = useMemo(
    () => scans.find((s) => s.id === selectedScanId) || null,
    [scans, selectedScanId],
  );

  const reportStats = useMemo(() => {
    const crit = activeScan?.severity_counts.CRITICAL ?? 0;
    const high = activeScan?.severity_counts.HIGH ?? 0;
    const med = activeScan?.severity_counts.MEDIUM ?? 0;
    const low = (activeScan?.severity_counts.LOW ?? 0) + (activeScan?.severity_counts.INFO ?? 0);
    const total = activeScan?.total_findings ?? findings.length;

    const score = total > 0 ? Math.max(5, 100 - crit * 18 - high * 8 - med * 3 - low) : 100;
    const grade =
      score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 55 ? 'C' : score >= 35 ? 'D' : 'F';

    const byFile = new Map<string, { total: number; critHigh: number }>();
    for (const f of findings) {
      const prev = byFile.get(f.file_path) || { total: 0, critHigh: 0 };
      prev.total += 1;
      if (f.severity === 'CRITICAL' || f.severity === 'HIGH') prev.critHigh += 1;
      byFile.set(f.file_path, prev);
    }
    const topFiles = [...byFile.entries()]
      .sort((a, b) => b[1].critHigh - a[1].critHigh || b[1].total - a[1].total)
      .slice(0, 6);

    let verdictTitle = '';
    let verdictBody = '';
    if (crit > 0) {
      verdictTitle =
        lang === 'ru'
          ? 'Требуется срочное устранение критических угроз'
          : 'Immediate remediation of critical risks required';
      verdictBody =
        lang === 'ru'
          ? `Найдено критических проблем: ${crit}, высоких: ${high}. Перед публикацией или деплоем закройте инъекции, опасное выполнение команд и отзовите найденные в коде секреты.`
          : `Detected ${crit} critical and ${high} high-severity issues. Remediate code injections and rotate exposed secrets prior to release.`;
    } else if (high > 0) {
      verdictTitle =
        lang === 'ru'
          ? 'Обнаружены риски высокого приоритета'
          : 'High-priority vulnerabilities detected';
      verdictBody =
        lang === 'ru'
          ? `Критических блокеров нет, но найдено ${high} проблем высокого уровня. Рекомендуется закрыть их в ближайшем обновлении.`
          : `No critical blockers, but ${high} high-severity findings should be addressed in the upcoming release.`;
    } else if (total > 0) {
      verdictTitle =
        lang === 'ru'
          ? 'Умеренный риск — критических уязвимостей нет'
          : 'Moderate risk — no critical or high vulnerabilities';
      verdictBody =
        lang === 'ru'
          ? 'В проекте есть только замечания среднего и низкого уровня (конфигурация и харденинг).'
          : 'Only medium and low hardening recommendations were identified.';
    } else {
      verdictTitle =
        lang === 'ru' ? 'Проект успешно прошёл проверку' : 'Audit passed cleanly';
      verdictBody =
        lang === 'ru'
          ? 'В проверенных файлах уязвимостей, опасных пакетов и утечек ключей не обнаружено.'
          : 'No vulnerabilities, vulnerable packages, or leaked credentials detected.';
    }

    return { crit, high, med, low, total, score, grade, topFiles, verdictTitle, verdictBody };
  }, [activeScan, findings, lang]);

  const visibleFindings = useMemo(() => {
    const order: Record<string, number> = {
      CRITICAL: 0,
      HIGH: 1,
      MEDIUM: 2,
      LOW: 3,
      INFO: 4,
      UNKNOWN: 5,
    };
    return [...findings]
      .filter((f) => sevFilter === 'ALL' || f.severity === sevFilter)
      .sort((a, b) => (order[a.severity] ?? 9) - (order[b.severity] ?? 9));
  }, [findings, sevFilter]);

  const handleExport = async (format: 'html' | 'sarif' | 'json', download = true) => {
    if (!selectedScanId) return;
    setExportingFmt(format);
    try {
      const res = await api.exportReport(selectedScanId, format);
      const isHtml = format === 'html';
      const text = isHtml
        ? String((res.content as { html?: string })?.html || '')
        : JSON.stringify(res.content, null, 2);
      setRawPreview(text);
      await loadList();

      if (download) {
        const ext = format === 'sarif' ? 'sarif.json' : format === 'html' ? 'html' : 'json';
        const projSlug = (activeScan?.project_name || 'project')
          .replace(/[^a-zA-Z0-9_-]+/g, '-')
          .toLowerCase();
        const defaultName = `vanguard-report-${projSlug}-${selectedScanId.slice(0, 8)}.${ext}`;

        if (window.vanguardDesktop?.isDesktop) {
          const savedPath = await window.vanguardDesktop.saveReport(defaultName, text);
          if (savedPath) {
            pushToast(
              lang === 'ru' ? `Отчёт сохранён: ${savedPath}` : `Saved ${savedPath}`,
              'success',
            );
          }
          return;
        }

        const blob = new Blob([text], {
          type: isHtml ? 'text/html;charset=utf-8' : 'application/json',
        });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = defaultName;
        a.click();
        URL.revokeObjectURL(url);
        pushToast(
          lang === 'ru' ? `Файл скачан: ${defaultName}` : `Downloaded ${defaultName}`,
          'success',
        );
      } else {
        setViewTab('raw');
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Report export failed', 'error');
    } finally {
      setExportingFmt(null);
    }
  };

  const denom = Math.max(reportStats.total, 1);

  return (
    <div className="vg-page-enter space-y-5">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
            {lang === 'ru' ? 'Отчёты по аудиту безопасности' : 'Security Audit Reports'}
          </h1>
          <p className="mt-0.5 text-xs text-zinc-400">
            {lang === 'ru'
              ? 'Наглядное резюме рисков, приоритетный план исправлений и выгрузка в HTML, SARIF 2.1.0 или JSON.'
              : 'Visual executive summary, prioritized remediation plan, and HTML / SARIF 2.1.0 / JSON export.'}
          </p>
        </div>

        {/* Export Actions */}
        {selectedScanId ? (
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={Boolean(exportingFmt)}
              onClick={() => handleExport('html', true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-3.5 py-2 text-xs font-semibold text-white shadow-sm shadow-[#F05032]/20 transition hover:bg-[#DC4225] disabled:opacity-50"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>
                {exportingFmt === 'html'
                  ? '…'
                  : lang === 'ru'
                    ? 'Скачать понятный HTML-отчёт'
                    : 'Download Readable HTML'}
              </span>
            </button>
            <button
              type="button"
              disabled={Boolean(exportingFmt)}
              onClick={() => handleExport('sarif', true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#242936] bg-[#131620] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500"
            >
              <FileCode className="h-3.5 w-3.5 text-zinc-400" />
              <span>SARIF 2.1.0</span>
            </button>
            <button
              type="button"
              disabled={Boolean(exportingFmt)}
              onClick={() => handleExport('json', true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#242936] bg-[#131620] px-3 py-2 text-xs font-medium text-zinc-200 hover:border-zinc-500"
            >
              <FileJson className="h-3.5 w-3.5 text-zinc-400" />
              <span>JSON</span>
            </button>
          </div>
        ) : null}
      </div>

      {/* Scan Selector + Mode Switcher */}
      <div className="vg-panel flex flex-wrap items-center justify-between gap-3 rounded-xl p-4">
        <div className="min-w-[260px] flex-1">
          <label htmlFor="report-scan-select" className="mb-1 block text-[11px] font-medium text-zinc-400">
            {lang === 'ru' ? 'Выберите проверенный проект / скан' : 'Select audited project / scan'}
          </label>
          <select
            id="report-scan-select"
            value={selectedScanId}
            onChange={(e) => setSelectedScanId(e.target.value)}
            className="w-full bg-[#090A0E] font-mono text-xs"
          >
            {scans.length === 0 ? (
              <option value="">
                {lang === 'ru' ? 'Проверок пока нет' : 'No audits available'}
              </option>
            ) : (
              scans.map((s) => (
                <option key={s.id} value={s.id}>
                  {formatProjectLabel(s.project_name)} — #{s.id.slice(0, 8)} (
                  {new Date(s.started_at).toLocaleDateString()} · {s.total_findings}{' '}
                  {lang === 'ru' ? 'проблем' : 'issues'})
                </option>
              ))
            )}
          </select>
        </div>

        <div className="inline-flex rounded-lg border border-[#1E222D] bg-[#0B0D12] p-0.5 text-xs">
          <button
            type="button"
            onClick={() => setViewTab('visual')}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              viewTab === 'visual' ? 'bg-[#191D28] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {lang === 'ru' ? 'Наглядный отчёт' : 'Visual Report'}
          </button>
          <button
            type="button"
            onClick={() => {
              setViewTab('raw');
              if (!rawPreview && selectedScanId) handleExport('json', false);
            }}
            className={`rounded-md px-3 py-1.5 font-medium transition ${
              viewTab === 'raw' ? 'bg-[#191D28] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {lang === 'ru' ? 'Структура JSON / SARIF' : 'Raw JSON / SARIF'}
          </button>
        </div>
      </div>

      {!activeScan ? (
        <div className="vg-panel rounded-xl p-12 text-center text-xs text-zinc-500">
          {lang === 'ru'
            ? 'Сначала выполните проверку папки или GitHub-репозитория, чтобы сформировать подробный отчёт.'
            : 'Run a folder or GitHub repository audit first to generate an interactive report.'}
        </div>
      ) : viewTab === 'visual' ? (
        <div className="space-y-4">
          {/* Executive Verdict Card */}
          <div className="vg-panel rounded-xl border-l-4 border-l-[#F05032] p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="max-w-3xl space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs text-zinc-400">
                  <span className="font-semibold text-zinc-100">
                    {activeScan.project_name || 'Project'}
                  </span>
                  <span>&middot;</span>
                  <ScanStatusBadge status={activeScan.status} />
                  <span>&middot;</span>
                  <span className="font-mono">
                    {activeScan.commit_hash ? activeScan.commit_hash.slice(0, 10) : activeScan.branch || 'local'}
                  </span>
                </div>
                <h2 className="text-base font-semibold text-zinc-100">
                  {reportStats.verdictTitle}
                </h2>
                <p className="text-xs leading-relaxed text-zinc-300">{reportStats.verdictBody}</p>
              </div>

              <div className="flex items-center gap-3 rounded-xl border border-[#242936] bg-[#0B0D12] px-4 py-3">
                <div className="text-right">
                  <span className="block text-[10px] uppercase tracking-wider text-zinc-500">
                    {lang === 'ru' ? 'Итоговая оценка' : 'Security Grade'}
                  </span>
                  <span className="font-mono text-xl font-bold text-zinc-100 tabular-nums">
                    {reportStats.score}/100
                  </span>
                </div>
                <span
                  className={`flex h-11 w-11 items-center justify-center rounded-lg border font-mono text-lg font-bold ${
                    reportStats.grade === 'A'
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-400'
                      : reportStats.grade === 'B'
                        ? 'border-sky-500/40 bg-sky-500/15 text-sky-400'
                        : reportStats.grade === 'C'
                          ? 'border-amber-500/40 bg-amber-500/15 text-amber-300'
                          : 'border-[#F05032]/50 bg-[#F05032]/15 text-[#FF8A73]'
                  }`}
                >
                  {reportStats.grade}
                </span>
              </div>
            </div>

            {/* Stacked Visual Proportional Bar */}
            <div className="mt-4">
              <div className="flex h-2.5 overflow-hidden rounded-full bg-[#171A24]">
                <div
                  style={{ width: `${(reportStats.crit / denom) * 100}%` }}
                  className="bg-red-500"
                />
                <div
                  style={{ width: `${(reportStats.high / denom) * 100}%` }}
                  className="bg-orange-500"
                />
                <div
                  style={{ width: `${(reportStats.med / denom) * 100}%` }}
                  className="bg-amber-400"
                />
                <div
                  style={{ width: `${(reportStats.low / denom) * 100}%` }}
                  className="bg-blue-500"
                />
              </div>
              <div className="mt-2 flex flex-wrap gap-4 font-mono text-[11px] text-zinc-400 tabular-nums">
                <span className="text-red-400">
                  ● {lang === 'ru' ? 'Критические' : 'Critical'}: {reportStats.crit}
                </span>
                <span className="text-orange-400">
                  ● {lang === 'ru' ? 'Высокие' : 'High'}: {reportStats.high}
                </span>
                <span className="text-amber-300">
                  ● {lang === 'ru' ? 'Средние' : 'Medium'}: {reportStats.med}
                </span>
                <span className="text-blue-400">
                  ● {lang === 'ru' ? 'Низкие' : 'Low'}: {reportStats.low}
                </span>
              </div>
            </div>
          </div>

          {/* Priority Action Plan + Top Risky Files */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <div className="vg-panel rounded-xl p-4 lg:col-span-7">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                {lang === 'ru' ? 'План исправлений по шагам' : 'Prioritized Remediation Plan'}
              </h3>
              <div className="mt-3 space-y-2.5 text-xs">
                {[
                  {
                    step: '1',
                    title:
                      lang === 'ru'
                        ? 'Шаг 1 — Устранить критические уязвимости и утечки секретов'
                        : 'Step 1 — Fix critical vulnerabilities & exposed secrets',
                    count: reportStats.crit,
                    desc:
                      lang === 'ru'
                        ? 'Закройте SQL/командные инъекции и перенесите любые ключи и пароли в переменные окружения (.env).'
                        : 'Eliminate injection vectors and rotate hardcoded credentials immediately.',
                    tone: 'border-red-500/30 bg-red-500/8 text-red-300',
                  },
                  {
                    step: '2',
                    title:
                      lang === 'ru'
                        ? 'Шаг 2 — Обновить опасные зависимости и опасные вызовы'
                        : 'Step 2 — Upgrade vulnerable packages & high-risk calls',
                    count: reportStats.high,
                    desc:
                      lang === 'ru'
                        ? 'Обновите пакеты с известными CVE и замените небезопасную десериализацию или слабые хеши.'
                        : 'Upgrade packages with known CVEs and replace unsafe deserialization.',
                    tone: 'border-orange-500/30 bg-orange-500/8 text-orange-300',
                  },
                  {
                    step: '3',
                    title:
                      lang === 'ru'
                        ? 'Шаг 3 — Плановая защита конфигурации и контейнеров'
                        : 'Step 3 — Configuration & container hardening',
                    count: reportStats.med + reportStats.low,
                    desc:
                      lang === 'ru'
                        ? 'Зафиксируйте версии базовых образов Docker, добавьте непривилегированного пользователя USER.'
                        : 'Pin base container tags and enforce non-root container execution.',
                    tone: 'border-[#242936] bg-[#0C0E13] text-zinc-300',
                  },
                ].map((item) => (
                  <div key={item.step} className={`rounded-lg border p-3 ${item.tone}`}>
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-zinc-100">{item.title}</span>
                      <span className="rounded bg-black/30 px-2 py-0.5 font-mono text-[11px] tabular-nums">
                        {item.count} {lang === 'ru' ? 'шт.' : 'items'}
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] leading-relaxed text-zinc-400">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            <div className="vg-panel rounded-xl p-4 lg:col-span-5">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                {lang === 'ru' ? 'Наиболее уязвимые файлы' : 'Most Affected Files'}
              </h3>
              {reportStats.topFiles.length === 0 ? (
                <div className="mt-6 flex flex-col items-center justify-center py-6 text-center text-xs text-zinc-500">
                  <ShieldCheck className="h-7 w-7 text-emerald-400" />
                  <p className="mt-2">
                    {lang === 'ru' ? 'Проблемных файлов нет' : 'No affected files'}
                  </p>
                </div>
              ) : (
                <div className="mt-3 divide-y divide-[#181B24] rounded-lg border border-[#1D212B] bg-[#0B0D12]">
                  {reportStats.topFiles.map(([fp, info]) => (
                    <div
                      key={fp}
                      className="flex items-center justify-between gap-2 px-3 py-2.5 text-xs"
                    >
                      <span className="flex min-w-0 items-center gap-2 font-mono text-zinc-200">
                        <FileCode2 className="h-3.5 w-3.5 shrink-0 text-[#F05032]" />
                        <span className="truncate" title={fp}>
                          {fp}
                        </span>
                      </span>
                      <span className="shrink-0 rounded bg-[#161922] px-2 py-0.5 font-mono text-[11px] text-zinc-300 tabular-nums">
                        {info.total} {lang === 'ru' ? 'пробл.' : 'issues'}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Readable Findings Breakdown */}
          <div className="vg-panel overflow-hidden rounded-xl">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1D212B] px-4 py-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                {lang === 'ru'
                  ? `Полный разбор обнаруженных проблем (${visibleFindings.length})`
                  : `Detailed Findings Breakdown (${visibleFindings.length})`}
              </h3>

              <div className="flex flex-wrap gap-1 text-[11px]">
                {(
                  [
                    ['ALL', lang === 'ru' ? 'Все' : 'All'],
                    ['CRITICAL', lang === 'ru' ? 'Критические' : 'Critical'],
                    ['HIGH', lang === 'ru' ? 'Высокие' : 'High'],
                    ['MEDIUM', lang === 'ru' ? 'Средние' : 'Medium'],
                    ['LOW', lang === 'ru' ? 'Низкие' : 'Low'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setSevFilter(id)}
                    className={`rounded-md px-2.5 py-1 font-medium transition ${
                      sevFilter === id
                        ? 'bg-[#F05032] text-white'
                        : 'bg-[#0B0D12] text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {loadingFindings ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                {lang === 'ru' ? 'Формирование отчёта…' : 'Loading report items…'}
              </div>
            ) : visibleFindings.length === 0 ? (
              <div className="p-8 text-center text-xs text-zinc-500">
                <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-400" />
                <p className="mt-2">
                  {lang === 'ru'
                    ? 'По выбранному фильтру замечаний нет.'
                    : 'No findings match the selected severity filter.'}
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[#181B24]">
                {visibleFindings.map((f) => (
                  <div key={f.id} className="p-4 text-xs hover:bg-[#12151E]">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <AlertTriangle className="h-3.5 w-3.5 text-[#F05032]" />
                        <SeverityBadge severity={f.severity} />
                        <span className="text-sm font-semibold text-zinc-100">{f.title}</span>
                      </div>
                      <code className="rounded border border-[#222633] bg-[#0B0D12] px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                        {f.file_path}:{f.line_start || 1}
                      </code>
                    </div>

                    {f.description ? (
                      <p className="mt-2 whitespace-pre-line leading-relaxed text-zinc-300">
                        {f.description}
                      </p>
                    ) : null}

                    {f.recommendation ? (
                      <div className="mt-2.5 rounded-lg border border-emerald-500/25 bg-emerald-500/6 px-3 py-2">
                        <div className="flex items-start gap-1.5 text-emerald-300">
                          <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <div className="whitespace-pre-line font-mono text-[11px] leading-relaxed">
                            {f.recommendation}
                          </div>
                        </div>
                      </div>
                    ) : null}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="vg-panel overflow-hidden rounded-xl">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1D212B] bg-[#0C0E13] px-4 py-2.5">
            <span className="font-mono text-xs text-zinc-300">
              {lang === 'ru' ? 'Предпросмотр экспортируемого файла' : 'Structured Export Preview'}
            </span>
            <div className="flex gap-1.5">
              {(['json', 'sarif', 'html'] as const).map((fmt) => (
                <button
                  key={fmt}
                  type="button"
                  onClick={() => handleExport(fmt, false)}
                  className="rounded border border-[#242936] bg-[#131620] px-2.5 py-1 font-mono text-[11px] uppercase text-zinc-300 hover:text-white"
                >
                  {fmt}
                </button>
              ))}
            </div>
          </div>
          <pre className="max-h-[480px] overflow-auto bg-[#090A0E] p-4 font-mono text-xs text-zinc-300">
            {rawPreview || (lang === 'ru' ? 'Загрузка структуры…' : 'Loading payload…')}
          </pre>
        </div>
      )}

      {/* Export History */}
      {history.length > 0 ? (
        <div className="vg-panel overflow-hidden rounded-xl">
          <div className="border-b border-[#1D212B] px-4 py-2.5">
            <h3 className="text-xs font-semibold uppercase tracking-wider text-zinc-400">
              {lang === 'ru' ? 'История выгруженных отчётов' : 'Generated Report History'}
            </h3>
          </div>
          <div className="divide-y divide-[#171A23]">
            {history.slice(0, 8).map((r) => (
              <div
                key={r.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs"
              >
                <div className="flex items-center gap-2.5">
                  <Download className="h-3.5 w-3.5 text-zinc-500" />
                  <span className="font-medium text-zinc-200">{r.project_name}</span>
                  <span className="rounded bg-[#171A24] px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-300">
                    {r.format}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                  {new Date(r.created_at).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
};
