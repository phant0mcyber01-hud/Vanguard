import React, { useEffect, useState } from 'react';
import { Download, FileJson, FileCode } from 'lucide-react';
import { api } from '../api/client';
import type { ReportRecord, Scan } from '../types';
import { ScanStatusBadge } from '../components/StatusBadge';

export const ReportsPage: React.FC = () => {
  const [scans, setScans] = useState<Scan[]>([]);
  const [history, setHistory] = useState<ReportRecord[]>([]);
  const [selectedScanId, setSelectedScanId] = useState('');
  const [format, setFormat] = useState<'json' | 'sarif'>('sarif');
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
      const text = JSON.stringify(res.content, null, 2);
      setPreview(text);
      await load();

      if (download) {
        const blob = new Blob([text], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `vanguard-${selectedScanId.slice(0, 8)}.${format === 'sarif' ? 'sarif.json' : 'json'}`;
        a.click();
        URL.revokeObjectURL(url);
      }
    } finally {
      setGenerating(false);
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Reports</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Generate machine-readable JSON and GitHub-compatible SARIF 2.1.0 security reports.
        </p>
      </div>

      <div className="rounded-xl border border-[#222630] bg-[#111318] p-5">
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="md:col-span-2">
            <label htmlFor="report-scan" className="mb-1.5 block text-xs font-medium text-zinc-300">
              Select scan
            </label>
            <select
              id="report-scan"
              value={selectedScanId}
              onChange={(e) => setSelectedScanId(e.target.value)}
              className="w-full font-mono text-xs"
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

          <div>
            <label htmlFor="report-fmt" className="mb-1.5 block text-xs font-medium text-zinc-300">
              Export format
            </label>
            <select
              id="report-fmt"
              value={format}
              onChange={(e) => setFormat(e.target.value as 'json' | 'sarif')}
              className="w-full text-xs"
            >
              <option value="sarif">SARIF 2.1.0 (.sarif.json)</option>
              <option value="json">Vanguard JSON (.json)</option>
            </select>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2.5">
          <button
            type="button"
            disabled={!selectedScanId || generating}
            onClick={() => handleGenerate(false)}
            className="inline-flex items-center gap-2 rounded-lg border border-[#222630] bg-[#0A0B0E] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-[#161921] disabled:opacity-40"
          >
            {format === 'sarif' ? <FileCode className="h-3.5 w-3.5" /> : <FileJson className="h-3.5 w-3.5" />}
            <span>{generating ? 'Generating...' : 'Preview report'}</span>
          </button>
          <button
            type="button"
            disabled={!selectedScanId || generating}
            onClick={() => handleGenerate(true)}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F05032] px-4 py-2 text-xs font-medium text-white hover:bg-[#DC4225] disabled:opacity-40"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Download {format.toUpperCase()}</span>
          </button>
        </div>

        {preview ? (
          <div className="mt-5">
            <p className="mb-2 text-xs font-medium text-zinc-400">Report preview</p>
            <pre className="max-h-96 overflow-auto rounded-lg border border-[#222630] bg-[#0A0B0E] p-4 font-mono text-xs text-zinc-300">
              {preview}
            </pre>
          </div>
        ) : null}
      </div>

      {/* Export Audit Log */}
      <div className="overflow-hidden rounded-xl border border-[#222630] bg-[#111318]">
        <div className="border-b border-[#222630] px-5 py-4">
          <h2 className="text-sm font-semibold text-zinc-100">Generated report history</h2>
        </div>
        {history.length === 0 ? (
          <p className="px-5 py-8 text-center text-xs text-zinc-500">
            No reports have been exported yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#222630] bg-[#0D0F14] text-xs text-zinc-400">
                  <th className="px-5 py-3">Project</th>
                  <th className="px-4 py-3">Scan ID</th>
                  <th className="px-4 py-3">Format</th>
                  <th className="px-4 py-3">Scan Status</th>
                  <th className="px-4 py-3 text-right">Generated At</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222630]">
                {history.map((r) => (
                  <tr key={r.id} className="hover:bg-[#161921]">
                    <td className="px-5 py-3 font-medium text-zinc-200">{r.project_name}</td>
                    <td className="px-4 py-3 font-mono text-xs text-zinc-400">{r.scan_id.slice(0, 12)}</td>
                    <td className="px-4 py-3">
                      <span className="rounded border border-[#222630] bg-[#0A0B0E] px-2 py-0.5 font-mono text-xs uppercase text-zinc-300">
                        {r.format}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <ScanStatusBadge status={r.scan_status} />
                    </td>
                    <td className="px-4 py-3 text-right font-mono text-xs text-zinc-400 tabular-nums">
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
