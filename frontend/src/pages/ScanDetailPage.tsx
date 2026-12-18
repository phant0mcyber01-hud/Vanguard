import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  FileCode,
  FileJson,
  FileText,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { api } from '../api/client';
import type { Finding, FindingStatus, Scan } from '../types';
import type { Lang } from '../i18n/translations';
import { FindingDrawer } from '../components/FindingDrawer';
import { SeverityBadge } from '../components/SeverityBadge';
import { FindingStatusBadge, ScanStatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';
import {
  computeScanScore,
  downloadScanReport,
  formatProjectLabel,
  parseFindingDetails,
} from '../utils/reportHelpers';

interface ScanDetailPageProps {
  scanId: string;
  onBack: () => void;
  lang?: Lang;
}

export const ScanDetailPage: React.FC<ScanDetailPageProps> = ({
  scanId,
  onBack,
  lang = 'ru',
}) => {
  const { pushToast } = useToast();
  const [scan, setScan] = useState<Scan | null>(null);
  const [findings, setFindings] = useState<Finding[]>([]);
  const [selectedFinding, setSelectedFinding] = useState<Finding | null>(null);
  const [loading, setLoading] = useState(true);
  const [deleting, setDeleting] = useState(false);
  const [exportingFmt, setExportingFmt] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [s, f] = await Promise.all([
        api.getScan(scanId),
        api.listFindings({ scanId, pageSize: 100 }),
      ]);
      setScan(s);
      setFindings(f.items);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [scanId]);

  const handleDownloadReport = async (format: 'html' | 'json' | 'sarif') => {
    if (!scan) return;
    setExportingFmt(format);
    try {
      const msg = await downloadScanReport(scan, format, lang);
      if (msg) pushToast(msg, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Report export failed', 'error');
    } finally {
      setExportingFmt(null);
    }
  };

  const handleStatusChange = async (findingId: string, status: FindingStatus, comment?: string) => {
    const updated = await api.updateFindingStatus(findingId, status, comment);
    setFindings((prev) => prev.map((item) => (item.id === findingId ? updated : item)));
    setSelectedFinding(updated);
  };

  const handleDeleteScan = async () => {
    const confirmed = window.confirm(
      lang === 'ru'
        ? 'Удалить этот аудит и все связанные с ним находки и отчёты?'
        : 'Delete this audit and all associated findings and reports?',
    );
    if (!confirmed) return;
    setDeleting(true);
    try {
      await api.deleteScan(scanId);
      pushToast(lang === 'ru' ? 'Аудит удалён' : 'Audit deleted', 'success');
      onBack();
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to delete audit', 'error');
      setDeleting(false);
    }
  };

  if (loading || !scan) {
    return <div className="h-56 animate-pulse rounded-xl border border-[#222630] bg-[#111318]" />;
  }

  const summary = computeScanScore(scan, lang);
  const displayName = formatProjectLabel(scan.project_name);

  return (
    <div className="vg-page-enter space-y-5">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>{lang === 'ru' ? 'Назад к истории проверок' : 'Back to audit history'}</span>
        </button>

        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-semibold text-zinc-100">{displayName}</h1>
              <ScanStatusBadge status={scan.status} />
            </div>
            <p className="mt-1 font-mono text-xs text-zinc-400">
              {lang === 'ru' ? 'Аудит' : 'Audit'} #{scan.id.slice(0, 8)} &middot;{' '}
              {scan.branch || 'local'}
              {scan.commit_hash ? ` · ${scan.commit_hash.slice(0, 10)}` : ''} &middot;{' '}
              {new Date(scan.started_at).toLocaleString()}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={Boolean(exportingFmt)}
              onClick={() => void handleDownloadReport('html')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-3 py-2 text-xs font-semibold text-white hover:bg-[#DC4225] disabled:opacity-50"
            >
              <FileText className="h-3.5 w-3.5" />
              <span>
                {exportingFmt === 'html'
                  ? '…'
                  : lang === 'ru'
                    ? 'Скачать HTML-отчёт'
                    : 'Download HTML Report'}
              </span>
            </button>
            <button
              type="button"
              disabled={Boolean(exportingFmt)}
              onClick={() => void handleDownloadReport('sarif')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#222630] bg-[#111318] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-[#161921] disabled:opacity-50"
            >
              <FileCode className="h-3.5 w-3.5 text-zinc-400" />
              <span>SARIF 2.1.0</span>
            </button>
            <button
              type="button"
              disabled={Boolean(exportingFmt)}
              onClick={() => void handleDownloadReport('json')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#222630] bg-[#111318] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-[#161921] disabled:opacity-50"
            >
              <FileJson className="h-3.5 w-3.5 text-zinc-400" />
              <span>JSON</span>
            </button>
            <button
              type="button"
              disabled={deleting}
              onClick={handleDeleteScan}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs font-medium text-red-400 hover:bg-red-500/20 disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{lang === 'ru' ? 'Удалить аудит' : 'Delete audit'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Clear Executive Report Summary Card */}
      <div className="rounded-xl border border-[#1E222D] bg-[#101218] p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div
              className={`flex h-14 w-14 shrink-0 flex-col items-center justify-center rounded-xl border font-mono ${summary.badgeClass}`}
            >
              <span className="text-xl font-bold leading-none">{summary.grade}</span>
              <span className="mt-0.5 text-[10px] opacity-80">{summary.score}/100</span>
            </div>
            <div className="max-w-2xl">
              <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                {lang === 'ru' ? 'Резюме отчёта безопасности' : 'Security Audit Summary'}
              </p>
              <h2 className="mt-0.5 text-base font-semibold text-zinc-100">
                {summary.verdictTitle}
              </h2>
              <p className="mt-1 text-xs leading-relaxed text-zinc-400">{summary.verdictBody}</p>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 font-mono text-xs tabular-nums">
            <div className="rounded-lg border border-red-500/20 bg-red-500/10 px-3 py-2 text-center">
              <div className="text-base font-bold text-red-400">{summary.crit}</div>
              <div className="text-[10px] text-red-300/80">CRIT</div>
            </div>
            <div className="rounded-lg border border-orange-500/20 bg-orange-500/10 px-3 py-2 text-center">
              <div className="text-base font-bold text-orange-400">{summary.high}</div>
              <div className="text-[10px] text-orange-300/80">HIGH</div>
            </div>
            <div className="rounded-lg border border-amber-500/20 bg-amber-500/10 px-3 py-2 text-center">
              <div className="text-base font-bold text-amber-300">{summary.med}</div>
              <div className="text-[10px] text-amber-200/80">MED</div>
            </div>
            <div className="rounded-lg border border-blue-500/20 bg-blue-500/10 px-3 py-2 text-center">
              <div className="text-base font-bold text-blue-400">{summary.low}</div>
              <div className="text-[10px] text-blue-300/80">LOW</div>
            </div>
          </div>
        </div>
      </div>

      {/* Scan Findings List with Inline Attack Scenarios & Fixes */}
      <div className="overflow-hidden rounded-xl border border-[#222630] bg-[#111318]">
        <div className="flex items-center justify-between border-b border-[#222630] px-5 py-4">
          <h2 className="text-sm font-semibold text-zinc-100">
            {lang === 'ru'
              ? `Обнаруженные проблемы и рекомендации (${findings.length})`
              : `Detected Findings & Remediation (${findings.length})`}
          </h2>
          <span className="text-[11px] text-zinc-500">
            {lang === 'ru'
              ? 'Нажмите на находку, чтобы изменить её статус'
              : 'Click any finding to update its triage status'}
          </span>
        </div>
        {findings.length === 0 ? (
          <div className="flex flex-col items-center gap-2 px-5 py-10 text-center text-xs text-emerald-300">
            <ShieldCheck className="h-6 w-6" />
            <span>
              {lang === 'ru'
                ? 'В этом аудите уязвимостей и утечек секретов не обнаружено.'
                : 'No findings detected in this scan.'}
            </span>
          </div>
        ) : (
          <div className="divide-y divide-[#222630]">
            {findings.map((f) => {
              const parsed = parseFindingDetails(f.description);
              const owasp = parsed.owasp;
              const attackScenario = parsed.attackScenario;

              return (
                <div
                  key={f.id}
                  onClick={() => setSelectedFinding(f)}
                  className="cursor-pointer space-y-2 px-5 py-4 transition hover:bg-[#161921]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <SeverityBadge severity={f.severity} />
                        <span className="text-sm font-medium text-zinc-100">{f.title}</span>
                        {owasp ? (
                          <span className="rounded border border-[#F05032]/30 bg-[#F05032]/10 px-1.5 py-0.5 font-mono text-[10px] text-[#FF8A75]">
                            {owasp}
                          </span>
                        ) : null}
                      </div>
                      <p className="mt-1 truncate font-mono text-xs text-zinc-500">
                        {f.file_path}
                        {f.line_start ? `:${f.line_start}` : ''} &middot; {f.rule_id}
                      </p>
                    </div>
                    <FindingStatusBadge status={f.status} />
                  </div>

                  {parsed.summary ? (
                    <p className="whitespace-pre-line text-xs leading-relaxed text-zinc-300">
                      {parsed.summary}
                    </p>
                  ) : null}

                  {attackScenario ? (
                    <div className="flex items-start gap-2 rounded-md border border-orange-500/20 bg-orange-500/5 px-3 py-2 text-[11px] leading-relaxed text-orange-200/90">
                      <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-orange-400" />
                      <div>
                        <span className="font-semibold text-orange-300">
                          {lang === 'ru' ? 'Сценарий атаки: ' : 'Attack scenario: '}
                        </span>
                        <span>{attackScenario}</span>
                      </div>
                    </div>
                  ) : null}

                  {f.recommendation ? (
                    <div className="flex items-start gap-2 rounded-md border border-emerald-500/20 bg-emerald-500/5 px-3 py-2 text-[11px] leading-relaxed text-emerald-200/90">
                      <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-400" />
                      <div>
                        <span className="font-semibold text-emerald-300">
                          {lang === 'ru' ? 'Как исправить: ' : 'How to fix: '}
                        </span>
                        <span>{f.recommendation}</span>
                      </div>
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        )}
      </div>

      <FindingDrawer
        finding={selectedFinding}
        onClose={() => setSelectedFinding(null)}
        onStatusChange={handleStatusChange}
      />
    </div>
  );
};
