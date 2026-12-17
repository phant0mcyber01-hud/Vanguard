import React, { useEffect, useState } from 'react';
import { ArrowLeft, Download, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import type { Finding, FindingStatus, Scan } from '../types';
import type { Lang } from '../i18n/translations';
import { FindingDrawer } from '../components/FindingDrawer';
import { SeverityBadge } from '../components/SeverityBadge';
import { FindingStatusBadge, ScanStatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';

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

  const handleDownloadReport = async (format: 'json' | 'sarif') => {
    const res = await api.exportReport(scanId, format);
    const blob = new Blob([JSON.stringify(res.content, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vanguard-scan-${scanId.slice(0, 8)}.${format === 'sarif' ? 'sarif.json' : 'json'}`;
    a.click();
    URL.revokeObjectURL(url);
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

  return (
    <div className="space-y-6">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to scans</span>
        </button>

        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-2xl font-semibold text-zinc-100">
                {scan.project_name || 'Scan'}
              </h1>
              <ScanStatusBadge status={scan.status} />
            </div>
            <p className="mt-1 font-mono text-xs text-zinc-400">
              Scan {scan.id} &middot; Commit {scan.commit_hash?.slice(0, 12) || 'n/a'}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => handleDownloadReport('json')}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#222630] bg-[#111318] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-[#161921]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export JSON</span>
            </button>
            <button
              type="button"
              onClick={() => handleDownloadReport('sarif')}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-3 py-2 text-xs font-medium text-white hover:bg-[#DC4225]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Export SARIF 2.1.0</span>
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

      {/* Analyzer Status Cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
        {scan.tools.map((tool) => (
          <div key={tool.id} className="rounded-xl border border-[#222630] bg-[#111318] p-4">
            <div className="flex items-center justify-between">
              <span className="font-mono text-sm font-semibold text-zinc-100">{tool.tool_name}</span>
              <ScanStatusBadge status={tool.status} />
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-zinc-400 tabular-nums">
              <span>{tool.findings_count} findings</span>
              <span>{tool.duration_ms != null ? `${tool.duration_ms} ms` : '—'}</span>
            </div>
            {tool.tool_version ? (
              <p className="mt-1 font-mono text-[11px] text-zinc-500">{tool.tool_version}</p>
            ) : null}
            {tool.error_message ? (
              <p className="mt-2 rounded border border-red-500/25 bg-red-500/10 p-2 font-mono text-[11px] text-red-300">
                {tool.error_message}
              </p>
            ) : null}
          </div>
        ))}
      </div>

      {/* Scan Findings List */}
      <div className="overflow-hidden rounded-xl border border-[#222630] bg-[#111318]">
        <div className="border-b border-[#222630] px-5 py-4">
          <h2 className="text-sm font-semibold text-zinc-100">
            Normalized findings ({findings.length})
          </h2>
        </div>
        {findings.length === 0 ? (
          <p className="px-5 py-10 text-center text-xs text-zinc-500">
            No findings detected in this scan.
          </p>
        ) : (
          <div className="divide-y divide-[#222630]">
            {findings.map((f) => (
              <div
                key={f.id}
                onClick={() => setSelectedFinding(f)}
                className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-5 py-3.5 transition hover:bg-[#161921]"
              >
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <SeverityBadge severity={f.severity} />
                    <span className="font-medium text-sm text-zinc-100">{f.title}</span>
                  </div>
                  <p className="mt-1 truncate font-mono text-xs text-zinc-500">
                    {f.tool} &middot; {f.rule_id} &middot; {f.file_path}
                    {f.line_start ? `:${f.line_start}` : ''}
                  </p>
                </div>
                <FindingStatusBadge status={f.status} />
              </div>
            ))}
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
