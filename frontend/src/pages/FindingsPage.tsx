import React, { useEffect, useState } from 'react';
import { Filter, Search } from 'lucide-react';
import { api } from '../api/client';
import type { Finding, FindingStatus } from '../types';
import { FindingDrawer } from '../components/FindingDrawer';
import { SeverityBadge } from '../components/SeverityBadge';
import { FindingStatusBadge } from '../components/StatusBadge';

interface FindingsPageProps {
  externalSearch: string;
}

export const FindingsPage: React.FC<FindingsPageProps> = ({ externalSearch }) => {
  const [findings, setFindings] = useState<Finding[]>([]);
  const [total, setTotal] = useState(0);
  const [severity, setSeverity] = useState('');
  const [tool, setTool] = useState('');
  const [status, setStatus] = useState('');
  const [localSearch, setLocalSearch] = useState(externalSearch);
  const [loading, setLoading] = useState(true);
  const [selected, setSelected] = useState<Finding | null>(null);

  useEffect(() => {
    setLocalSearch(externalSearch);
  }, [externalSearch]);

  const load = async () => {
    setLoading(true);
    try {
      const res = await api.listFindings({
        severity: severity || undefined,
        tool: tool || undefined,
        status: status || undefined,
        search: localSearch || undefined,
        pageSize: 100,
      });
      setFindings(res.items);
      setTotal(res.total);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const t = setTimeout(load, 180);
    return () => clearTimeout(t);
  }, [severity, tool, status, localSearch]);

  const handleStatusChange = async (
    findingId: string,
    newStatus: FindingStatus,
    comment?: string,
  ) => {
    const updated = await api.updateFindingStatus(findingId, newStatus, comment);
    setFindings((prev) => prev.map((f) => (f.id === findingId ? updated : f)));
    setSelected(updated);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Findings</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Normalized vulnerabilities, misconfigurations, and redacted secrets across all scans.
        </p>
      </div>

      {/* Filter Bar — Linear-inspired crisp controls */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-[#222630] bg-[#111318] p-3.5">
        <div className="relative min-w-[220px] flex-1">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={localSearch}
            onChange={(e) => setLocalSearch(e.target.value)}
            placeholder="Search by title, rule ID, or file path..."
            className="w-full pl-10 pr-3 py-2 text-sm placeholder:text-zinc-500"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Filter className="h-4 w-4 text-zinc-500" aria-hidden="true" />
          <select
            value={severity}
            onChange={(e) => setSeverity(e.target.value)}
            aria-label="Filter by severity"
            className="text-xs"
          >
            <option value="">All severities</option>
            <option value="CRITICAL">Critical</option>
            <option value="HIGH">High</option>
            <option value="MEDIUM">Medium</option>
            <option value="LOW">Low</option>
            <option value="INFO">Info</option>
            <option value="UNKNOWN">Unknown</option>
          </select>

          <select
            value={tool}
            onChange={(e) => setTool(e.target.value)}
            aria-label="Filter by analyzer"
            className="text-xs"
          >
            <option value="">All tools</option>
            <option value="semgrep">Semgrep</option>
            <option value="trivy">Trivy</option>
            <option value="gitleaks">Gitleaks</option>
          </select>

          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filter by status"
            className="text-xs"
          >
            <option value="">All statuses</option>
            <option value="OPEN">Open</option>
            <option value="CONFIRMED">Confirmed</option>
            <option value="RESOLVED">Resolved</option>
            <option value="IGNORED">Ignored</option>
          </select>
        </div>
      </div>

      {/* Findings Table */}
      <div className="overflow-hidden rounded-xl border border-[#222630] bg-[#111318]">
        <div className="flex items-center justify-between border-b border-[#222630] px-5 py-3 text-xs text-zinc-400">
          <span className="tabular-nums">{total} matching findings</span>
          <span>Click any row to inspect details &amp; triage history</span>
        </div>

        {loading ? (
          <div className="p-8 text-center text-xs text-zinc-500">Loading findings...</div>
        ) : findings.length === 0 ? (
          <div className="p-12 text-center text-xs text-zinc-500">
            No findings match your current filters.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#222630] bg-[#0D0F14] text-xs text-zinc-400">
                  <th className="px-5 py-3">Severity</th>
                  <th className="px-4 py-3">Finding</th>
                  <th className="px-4 py-3">Location</th>
                  <th className="px-4 py-3">Tool</th>
                  <th className="px-4 py-3">Project</th>
                  <th className="px-4 py-3 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222630]">
                {findings.map((f) => (
                  <tr
                    key={f.id}
                    onClick={() => setSelected(f)}
                    className="cursor-pointer transition hover:bg-[#161921]"
                  >
                    <td className="px-5 py-3">
                      <SeverityBadge severity={f.severity} />
                    </td>
                    <td className="max-w-md px-4 py-3">
                      <p className="truncate font-medium text-zinc-100">{f.title}</p>
                      <p className="truncate font-mono text-[11px] text-zinc-500">{f.rule_id}</p>
                    </td>
                    <td className="max-w-xs px-4 py-3 font-mono text-xs text-zinc-400">
                      <span className="block truncate">
                        {f.file_path}
                        {f.line_start ? `:${f.line_start}` : ''}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <span className="rounded border border-[#222630] bg-[#0A0B0E] px-2 py-0.5 font-mono text-xs text-zinc-300">
                        {f.tool}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-xs text-zinc-400">
                      {f.project_name || f.project_id.slice(0, 8)}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <FindingStatusBadge status={f.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <FindingDrawer
        finding={selected}
        onClose={() => setSelected(null)}
        onStatusChange={handleStatusChange}
      />
    </div>
  );
};
