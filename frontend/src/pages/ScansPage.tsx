import React, { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';
import { api } from '../api/client';
import type { Scan } from '../types';
import { ScanStatusBadge } from '../components/StatusBadge';

interface ScansPageProps {
  onSelectScan: (scanId: string) => void;
}

const STATUS_TABS = ['', 'COMPLETED', 'PARTIAL', 'FAILED', 'RUNNING'] as const;

export const ScansPage: React.FC<ScansPageProps> = ({ onSelectScan }) => {
  const [scans, setScans] = useState<Scan[]>([]);
  const [statusFilter, setStatusFilter] = useState<string>('');
  const [loading, setLoading] = useState(true);

  const load = async (st?: string) => {
    setLoading(true);
    try {
      const data = await api.listScans({ status: st || undefined });
      setScans(data);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load(statusFilter);
  }, [statusFilter]);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Scans</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Execution history and per-analyzer health across all repositories.
          </p>
        </div>
        <button
          type="button"
          onClick={() => load(statusFilter)}
          className="inline-flex items-center gap-2 rounded-lg border border-[#222630] bg-[#111318] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-[#161921]"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-1.5 rounded-lg border border-[#222630] bg-[#111318] p-1 w-fit">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab || 'ALL'}
            type="button"
            onClick={() => setStatusFilter(tab)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition ${
              statusFilter === tab
                ? 'bg-[#161921] text-white'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {tab || 'All scans'}
          </button>
        ))}
      </div>

      <div className="overflow-hidden rounded-xl border border-[#222630] bg-[#111318]">
        {loading ? (
          <div className="p-8 text-center text-xs text-zinc-500">Loading scans...</div>
        ) : scans.length === 0 ? (
          <div className="p-12 text-center text-xs text-zinc-500">
            No scans match the selected filter.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#222630] bg-[#0D0F14] text-xs text-zinc-400">
                  <th className="px-5 py-3">Project / Scan</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Branch &amp; Commit</th>
                  <th className="px-4 py-3">Analyzers</th>
                  <th className="px-4 py-3">Findings</th>
                  <th className="px-4 py-3 text-right">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222630]">
                {scans.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => onSelectScan(s.id)}
                    className="cursor-pointer transition hover:bg-[#161921]"
                  >
                    <td className="px-5 py-3.5">
                      <p className="font-medium text-zinc-100">{s.project_name || 'Project'}</p>
                      <p className="font-mono text-[11px] text-zinc-500">{s.id}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <ScanStatusBadge status={s.status} />
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-zinc-400">
                      <span>{s.branch || '—'}</span>
                      {s.commit_hash ? <span className="ml-2 text-zinc-500">{s.commit_hash.slice(0, 8)}</span> : null}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1.5">
                        {s.tools.map((t) => (
                          <span
                            key={t.id}
                            className={`rounded border px-2 py-0.5 font-mono text-[11px] ${
                              t.status === 'COMPLETED'
                                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
                                : 'border-red-500/25 bg-red-500/10 text-red-400'
                            }`}
                          >
                            {t.tool_name}: {t.findings_count}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs tabular-nums">
                      <span className="mr-2 font-semibold text-zinc-100">{s.total_findings}</span>
                      <span className="mr-1.5 text-red-400">{s.severity_counts.CRITICAL}C</span>
                      <span className="mr-1.5 text-orange-400">{s.severity_counts.HIGH}H</span>
                      <span className="text-yellow-300">{s.severity_counts.MEDIUM}M</span>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-zinc-400 tabular-nums">
                      {new Date(s.started_at).toLocaleString()}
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
