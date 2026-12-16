import React, { useEffect, useState } from 'react';
import { Download, FileCode, FileJson, FileText } from 'lucide-react';
import { api } from '../api/client';
import type { ReportRecord, Scan } from '../types';
import { ScanStatusBadge } from '../components/StatusBadge';
import { useToast } from '../components/Toast';

export const ReportsPage: React.FC = () => {
  const { pushToast } = useToast();
  const [scans, setScans] = useState<Scan[]>([]);
  const [history, setHistory] = useState<ReportRecord[]>([]);
  const [selectedScanId, setSelectedScanId] = useState('');
  const [format, setFormat] = useState<'sarif' | 'json' | 'html'>('sarif');
  const [preview, setPreview] = useState<string | null>(null);
  const [generating, setGenerating] = useState(false);

  const load = async () => {
    const [scanList, reportList] = await Promise.all([api.listScans(), api.listReports()]);
    setScans(scanList);
    setHistory(reportList);
    if (scanList.length > 0 && !selectedScanId) {
      setSelectedScanId(scanList[0].id);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleGenerate = async (download = false) => {
    if (!selectedScanId) return;
    setGenerating(true);
    try {
      const res = await api.exportReport(selectedScanId, format);
      const isHtml = format === 'html';
      const text = isHtml
        ? String((res.content as { html?: string })?.html || '')
        : JSON.stringify(res.content, null, 2);
      setPreview(text);
      await load();

      if (download) {
        const ext = format === 'sarif' ? 'sarif.json' : format === 'html' ? 'html' : 'json';
        const defaultName = `vanguard-${selectedScanId.slice(0, 8)}.${ext}`;

        if (window.vanguardDesktop?.isDesktop) {
          const savedPath = await window.vanguardDesktop.saveReport(defaultName, text);
          if (savedPath) pushToast(`Saved ${savedPath}`, 'success');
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
        pushToast(`Downloaded ${defaultName}`, 'success');
      }
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="vg-page-enter space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
          Reports &amp; Executive Exports
        </h1>
        <p className="mt-0.5 text-xs text-zinc-500">
          Export SARIF 2.1.0 for GitHub Code Scanning, structured JSON, or standalone printable Executive HTML reports.
        </p>
      </div>

      <div className="vg-panel rounded-xl p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-12">
          <div className="md:col-span-7">
            <label htmlFor="report-scan" className="mb-1.5 block text-xs font-medium text-zinc-300">
              Select scan run
            </label>
            <select
              id="report-scan"
              value={selectedScanId}
              onChange={(e) => setSelectedScanId(e.target.value)}
              className="w-full bg-[#090A0E] font-mono text-xs"
            >
              {scans.length === 0 ? (
                <option value="">No scans available</option>
              ) : (
                scans.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.project_name || 'Project'} — {s.id.slice(0, 8)} ({s.status}, {s.total_findings} findings)
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="md:col-span-5">
            <span className="mb-1.5 block text-xs font-medium text-zinc-300">Report format</span>
            <div className="grid grid-cols-3 gap-1.5 rounded-lg border border-[#1D212B] bg-[#08090C] p-1">
              {(
                [
                  ['sarif', 'SARIF 2.1.0', FileCode],
                  ['html', 'Exec HTML', FileText],
                  ['json', 'Raw JSON', FileJson],
                ] as const
              ).map(([id, label, Icon]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setFormat(id)}
                  className={`inline-flex items-center justify-center gap-1.5 rounded-md py-1.5 text-xs font-medium transition ${
                    format === id ? 'bg-[#F05032] text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" />
                  <span>{label}</span>
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          <button
            type="button"
            disabled={!selectedScanId || generating}
            onClick={() => handleGenerate(false)}
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#242936] bg-[#141720] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-[#191D28] disabled:opacity-40"
          >
            <span>{generating ? 'Generating…' : 'Preview output'}</span>
          </button>
          <button
            type="button"
            disabled={!selectedScanId || generating}
            onClick={() => handleGenerate(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-4 py-2 text-xs font-semibold text-white hover:bg-[#DC4225] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export {format.toUpperCase()}</span>
          </button>
        </div>

        {preview ? (
          <div className="mt-4">
            <p className="mb-1.5 font-mono text-[11px] text-zinc-500">Output buffer preview</p>
            <pre className="max-h-96 overflow-auto rounded-lg border border-[#1D212B] bg-[#08090C] p-4 font-mono text-xs text-zinc-300">
              {preview}
            </pre>
          </div>
        ) : null}
      </div>

      {/* Export Audit Log */}
      <div className="vg-panel overflow-hidden rounded-xl">
        <div className="border-b border-[#1D212B] bg-[#0C0E13] px-4 py-3">
          <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-300">
            Generated report audit history
          </h2>
        </div>
        {history.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-zinc-500">
            No reports have been exported yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-[#1D212B] bg-[#0B0D12] font-mono text-[10.5px] uppercase text-zinc-500">
                  <th className="px-4 py-2.5">Project</th>
                  <th className="px-3 py-2.5">Scan ID</th>
                  <th className="px-3 py-2.5">Format</th>
                  <th className="px-3 py-2.5">Scan Status</th>
                  <th className="px-4 py-2.5 text-right">Generated At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#161922]">
                {history.map((r) => (
                  <tr key={r.id} className="hover:bg-[#141720]">
                    <td className="px-4 py-2.5 font-medium text-zinc-200">{r.project_name}</td>
                    <td className="px-3 py-2.5 font-mono text-zinc-400">{r.scan_id.slice(0, 12)}</td>
                    <td className="px-3 py-2.5">
                      <span className="rounded border border-[#1D212B] bg-[#090A0E] px-2 py-0.5 font-mono text-[11px] uppercase text-zinc-300">
                        {r.format}
                      </span>
                    </td>
                    <td className="px-3 py-2.5">
                      <ScanStatusBadge status={r.scan_status} />
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-zinc-400 tabular-nums">
                      {new Date(r.created_at).toLocaleString()}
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
