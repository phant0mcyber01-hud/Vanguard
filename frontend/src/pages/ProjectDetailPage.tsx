import React, { useEffect, useState } from 'react';
import { ArrowLeft, Copy, Check, GitBranch, GitCommit, GitCompare, Terminal } from 'lucide-react';
import { api } from '../api/client';
import type { Finding, Project, Scan, ScanComparison } from '../types';
import { ScanStatusBadge } from '../components/StatusBadge';
import { SeverityBadge } from '../components/SeverityBadge';

interface ProjectDetailPageProps {
  projectId: string;
  onBack: () => void;
  onSelectScan: (scanId: string) => void;
}

export const ProjectDetailPage: React.FC<ProjectDetailPageProps> = ({
  projectId,
  onBack,
  onSelectScan,
}) => {
  const [project, setProject] = useState<Project | null>(null);
  const [scans, setScans] = useState<Scan[]>([]);
  const [baseScanId, setBaseScanId] = useState('');
  const [targetScanId, setTargetScanId] = useState('');
  const [comparison, setComparison] = useState<ScanComparison | null>(null);
  const [diffTab, setDiffTab] = useState<'new' | 'resolved' | 'persisting'>('new');
  const [comparing, setComparing] = useState(false);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = async () => {
      setLoading(true);
      try {
        const [p, s] = await Promise.all([
          api.getProject(projectId),
          api.listProjectScans(projectId),
        ]);
        setProject(p);
        setScans(s);
        if (s.length >= 2) {
          setTargetScanId(s[0].id);
          setBaseScanId(s[1].id);
          api.compareScans(s[1].id, s[0].id).then(setComparison).catch(() => {});
        }
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [projectId]);

  const runComparison = async () => {
    if (!baseScanId || !targetScanId || baseScanId === targetScanId) return;
    setComparing(true);
    try {
      const diff = await api.compareScans(baseScanId, targetScanId);
      setComparison(diff);
    } finally {
      setComparing(false);
    }
  };

  if (loading || !project) {
    return <div className="h-48 animate-pulse rounded-xl border border-[#222630] bg-[#111318]" />;
  }

  const cliCmd = `vanguard scan ./project --project-id ${project.id}`;
  const diffRows: Finding[] =
    diffTab === 'new'
      ? comparison?.new_findings || []
      : diffTab === 'resolved'
        ? comparison?.resolved_findings || []
        : comparison?.persisting_findings || [];

  return (
    <div className="space-y-6">
      <div>
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-100"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Back to projects</span>
        </button>

        <div className="mt-3 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-zinc-100">{project.name}</h1>
            <p className="mt-1 text-sm text-zinc-400">
              {project.description || 'Repository security audit target'}
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-3 font-mono text-xs text-zinc-400">
              <span className="rounded border border-[#222630] bg-[#111318] px-2.5 py-1 text-zinc-200">
                {project.repository_name}
              </span>
              {project.branch ? (
                <span className="inline-flex items-center gap-1">
                  <GitBranch className="h-3.5 w-3.5 text-[#F05032]" />
                  {project.branch}
                </span>
              ) : null}
              {project.commit_hash ? (
                <span className="inline-flex items-center gap-1">
                  <GitCommit className="h-3.5 w-3.5 text-zinc-500" />
                  {project.commit_hash.slice(0, 12)}
                </span>
              ) : null}
            </div>
          </div>

          <div className="rounded-lg border border-[#222630] bg-[#111318] px-3.5 py-2.5">
            <div className="flex items-center gap-2 text-[11px] text-zinc-400">
              <Terminal className="h-3.5 w-3.5 text-[#F05032]" />
              <span>Run local scan</span>
            </div>
            <div className="mt-1.5 flex items-center gap-2">
              <code className="font-mono text-xs text-zinc-200">{cliCmd}</code>
              <button
                type="button"
                aria-label="Copy CLI command"
                onClick={() => {
                  navigator.clipboard.writeText(cliCmd);
                  setCopiedCmd(true);
                  setTimeout(() => setCopiedCmd(false), 1800);
                }}
                className="rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                {copiedCmd ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Scan Comparison Panel */}
      {scans.length >= 2 ? (
        <div className="rounded-xl border border-[#222630] bg-[#111318] p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <GitCompare className="h-4 w-4 text-[#F05032]" />
              <h2 className="text-sm font-semibold text-zinc-100">Compare two scans</h2>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <select
                value={baseScanId}
                onChange={(e) => setBaseScanId(e.target.value)}
                aria-label="Baseline scan"
                className="font-mono text-xs"
              >
                {scans.map((s) => (
                  <option key={s.id} value={s.id}>
                    Base: {s.id.slice(0, 8)} ({new Date(s.started_at).toLocaleDateString()})
                  </option>
                ))}
              </select>
              <span className="text-xs text-zinc-500">vs</span>
              <select
                value={targetScanId}
                onChange={(e) => setTargetScanId(e.target.value)}
                aria-label="Target scan"
                className="font-mono text-xs"
              >
                {scans.map((s) => (
                  <option key={s.id} value={s.id}>
                    Target: {s.id.slice(0, 8)} ({new Date(s.started_at).toLocaleDateString()})
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={comparing || !baseScanId || !targetScanId || baseScanId === targetScanId}
                onClick={runComparison}
                className="rounded-lg bg-[#F05032] px-3.5 py-2 text-xs font-medium text-white hover:bg-[#DC4225] disabled:opacity-40"
              >
                {comparing ? 'Comparing...' : 'Compare'}
              </button>
            </div>
          </div>

          {comparison ? (
            <div className="mt-5 space-y-4 border-t border-[#222630] pt-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-red-500/25 bg-red-500/5 p-3">
                  <p className="text-xs text-zinc-400">New findings</p>
                  <p className="mt-1 text-xl font-semibold text-red-400 tabular-nums">
                    +{comparison.summary.new_count}
                  </p>
                </div>
                <div className="rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-3">
                  <p className="text-xs text-zinc-400">Resolved</p>
                  <p className="mt-1 text-xl font-semibold text-emerald-400 tabular-nums">
                    -{comparison.summary.resolved_count}
                  </p>
                </div>
                <div className="rounded-lg border border-[#222630] bg-[#0A0B0E] p-3">
                  <p className="text-xs text-zinc-400">Persisting</p>
                  <p className="mt-1 text-xl font-semibold text-zinc-200 tabular-nums">
                    {comparison.summary.persisting_count}
                  </p>
                </div>
                <div className="rounded-lg border border-[#222630] bg-[#0A0B0E] p-3">
                  <p className="text-xs text-zinc-400">Net change</p>
                  <p
                    className={`mt-1 text-xl font-semibold tabular-nums ${
                      comparison.summary.net_change > 0
                        ? 'text-red-400'
                        : comparison.summary.net_change < 0
                          ? 'text-emerald-400'
                          : 'text-zinc-200'
                    }`}
                  >
                    {comparison.summary.net_change > 0 ? '+' : ''}
                    {comparison.summary.net_change}
                  </p>
                </div>
              </div>

              <div className="flex gap-2">
                {(
                  [
                    ['new', `New (${comparison.summary.new_count})`],
                    ['resolved', `Resolved (${comparison.summary.resolved_count})`],
                    ['persisting', `Persisting (${comparison.summary.persisting_count})`],
                  ] as const
                ).map(([tab, label]) => (
                  <button
                    key={tab}
                    type="button"
                    onClick={() => setDiffTab(tab)}
                    className={`rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                      diffTab === tab
                        ? 'bg-[#161921] text-white border border-zinc-700'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              {diffRows.length === 0 ? (
                <p className="text-xs text-zinc-500">No findings in this diff category.</p>
              ) : (
                <div className="divide-y divide-[#222630] rounded-lg border border-[#222630] bg-[#0A0B0E]">
                  {diffRows.map((f) => (
                    <div key={f.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs">
                      <div className="flex items-center gap-2.5">
                        <SeverityBadge severity={f.severity} />
                        <span className="font-medium text-zinc-100">{f.title}</span>
                        <span className="font-mono text-zinc-500">{f.tool}</span>
                      </div>
                      <span className="font-mono text-zinc-400">
                        {f.file_path}
                        {f.line_start ? `:${f.line_start}` : ''}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Scan History Table */}
      <div className="overflow-hidden rounded-xl border border-[#222630] bg-[#111318]">
        <div className="border-b border-[#222630] px-5 py-4">
          <h2 className="text-sm font-semibold text-zinc-100">Scan history ({scans.length})</h2>
        </div>
        {scans.length === 0 ? (
          <p className="px-5 py-10 text-center text-xs text-zinc-500">
            No scans recorded for this project yet.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#222630] bg-[#0D0F14] text-xs text-zinc-400">
                  <th className="px-5 py-3">Scan ID</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Commit</th>
                  <th className="px-4 py-3">Findings</th>
                  <th className="px-4 py-3">Severity breakdown</th>
                  <th className="px-4 py-3 text-right">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222630]">
                {scans.map((s) => (
                  <tr
                    key={s.id}
                    onClick={() => onSelectScan(s.id)}
                    className="cursor-pointer hover:bg-[#161921]"
                  >
                    <td className="px-5 py-3.5 font-mono text-xs text-zinc-200">{s.id.slice(0, 12)}</td>
                    <td className="px-4 py-3.5">
                      <ScanStatusBadge status={s.status} />
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-zinc-400">
                      {s.commit_hash ? s.commit_hash.slice(0, 8) : '—'}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-zinc-200 tabular-nums">
                      {s.total_findings}
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs tabular-nums">
                      <span className="mr-2 text-red-400">{s.severity_counts.CRITICAL}C</span>
                      <span className="mr-2 text-orange-400">{s.severity_counts.HIGH}H</span>
                      <span className="mr-2 text-yellow-300">{s.severity_counts.MEDIUM}M</span>
                      <span className="text-blue-400">{s.severity_counts.LOW}L</span>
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
