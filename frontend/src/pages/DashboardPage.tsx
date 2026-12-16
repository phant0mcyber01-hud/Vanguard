import React, { useEffect, useState } from 'react';
import { ArrowUpRight, FolderGit2, RefreshCw, ShieldAlert, Terminal } from 'lucide-react';
import { api } from '../api/client';
import type { DashboardSummary } from '../types';
import { ScanStatusBadge } from '../components/StatusBadge';
import type { NavSection } from '../components/Layout';

interface DashboardPageProps {
  onNavigate: (section: NavSection) => void;
  onSelectScan: (scanId: string) => void;
  onSelectProject: (projectId: string) => void;
}

export const DashboardPage: React.FC<DashboardPageProps> = ({
  onNavigate,
  onSelectScan,
  onSelectProject,
}) => {
  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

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

  const medLow =
    (summary?.by_severity.MEDIUM ?? 0) +
    (summary?.by_severity.LOW ?? 0) +
    (summary?.by_severity.INFO ?? 0);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">
            Security Operations
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Aggregated posture across Semgrep SAST, Trivy SCA/IaC, and Gitleaks secret detection.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={load}
            className="inline-flex items-center gap-2 rounded-lg border border-[#222630] bg-[#111318] px-3.5 py-2 text-xs font-medium text-zinc-200 transition hover:bg-[#161921]"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('projects')}
            className="inline-flex items-center gap-2 rounded-lg bg-[#F05032] px-3.5 py-2 text-xs font-medium text-white transition hover:bg-[#DC4225]"
          >
            <FolderGit2 className="h-3.5 w-3.5" />
            <span>Manage projects</span>
          </button>
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-4 text-sm text-red-300">
          {error}
        </div>
      ) : null}

      {/* KPI Row — Kyntra-inspired 4 compact metric panels */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="rounded-xl border border-[#222630] bg-[#111318] p-5">
          <p className="text-xs font-medium text-zinc-400">Total findings</p>
          <p className="mt-2 text-3xl font-semibold text-zinc-100 tabular-nums">
            {summary?.total_findings ?? 0}
          </p>
          <p className="mt-2 text-xs text-zinc-500 tabular-nums">
            {summary?.open_findings ?? 0} open across {summary?.total_projects ?? 0} projects
          </p>
        </div>

        <div className="rounded-xl border border-[#222630] bg-[#111318] p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">Critical</p>
            <span className="h-2 w-2 rounded-full bg-red-500" />
          </div>
          <p className="mt-2 text-3xl font-semibold text-red-400 tabular-nums">
            {summary?.by_severity.CRITICAL ?? 0}
          </p>
          <p className="mt-2 text-xs text-zinc-500">Immediate remediation required</p>
        </div>

        <div className="rounded-xl border border-[#222630] bg-[#111318] p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">High</p>
            <span className="h-2 w-2 rounded-full bg-orange-500" />
          </div>
          <p className="mt-2 text-3xl font-semibold text-orange-400 tabular-nums">
            {summary?.by_severity.HIGH ?? 0}
          </p>
          <p className="mt-2 text-xs text-zinc-500">Prioritize in current sprint</p>
        </div>

        <div className="rounded-xl border border-[#222630] bg-[#111318] p-5">
          <div className="flex items-center justify-between">
            <p className="text-xs font-medium text-zinc-400">Medium &amp; Low</p>
            <span className="h-2 w-2 rounded-full bg-yellow-400" />
          </div>
          <p className="mt-2 text-3xl font-semibold text-zinc-100 tabular-nums">{medLow}</p>
          <p className="mt-2 text-xs text-zinc-500 tabular-nums">
            {summary?.by_severity.MEDIUM ?? 0} medium / {summary?.by_severity.LOW ?? 0} low
          </p>
        </div>
      </div>

      {/* Analyzer Coverage + Status Split */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div className="rounded-xl border border-[#222630] bg-[#111318] p-5 lg:col-span-2">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-zinc-100">Findings by analyzer</h2>
            <button
              type="button"
              onClick={() => onNavigate('findings')}
              className="inline-flex items-center gap-1 text-xs text-zinc-400 hover:text-zinc-100"
            >
              <span>Inspect all</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>
          </div>

          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
            {[
              { key: 'semgrep', name: 'Semgrep', role: 'SAST Code Analysis' },
              { key: 'trivy', name: 'Trivy', role: 'Dependencies & IaC' },
              { key: 'gitleaks', name: 'Gitleaks', role: 'Secret Detection' },
            ].map((tool) => {
              const count = summary?.by_tool?.[tool.key] ?? 0;
              return (
                <div
                  key={tool.key}
                  className="rounded-lg border border-[#222630] bg-[#0A0B0E] p-4"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-medium text-zinc-200">{tool.name}</span>
                    <span className="text-lg font-semibold text-zinc-100 tabular-nums">
                      {count}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-zinc-500">{tool.role}</p>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-xl border border-[#222630] bg-[#111318] p-5">
          <h2 className="text-sm font-semibold text-zinc-100">Triage breakdown</h2>
          <div className="mt-4 space-y-2.5 text-xs">
            {(['OPEN', 'CONFIRMED', 'RESOLVED', 'IGNORED'] as const).map((st) => {
              const val = summary?.by_status?.[st] ?? 0;
              const total = Math.max(summary?.total_findings ?? 0, 1);
              const pct = Math.round((val / total) * 100);
              return (
                <div key={st}>
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-zinc-300">{st}</span>
                    <span className="text-zinc-400 tabular-nums">{val}</span>
                  </div>
                  <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-[#0A0B0E]">
                    <div
                      className={`h-full rounded-full ${
                        st === 'RESOLVED'
                          ? 'bg-emerald-500'
                          : st === 'CONFIRMED'
                            ? 'bg-[#F05032]'
                            : st === 'OPEN'
                              ? 'bg-zinc-400'
                              : 'bg-zinc-600'
                      }`}
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Recent Scans Table */}
      <div className="overflow-hidden rounded-xl border border-[#222630] bg-[#111318]">
        <div className="flex items-center justify-between border-b border-[#222630] px-5 py-4">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">Recent scans</h2>
            <p className="text-xs text-zinc-500">
              {summary?.total_scans ?? 0} total executions recorded
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('scans')}
            className="text-xs text-zinc-400 hover:text-zinc-100"
          >
            View scan history
          </button>
        </div>

        {!summary || summary.recent_scans.length === 0 ? (
          <div className="flex flex-col items-center justify-center px-6 py-12 text-center">
            <Terminal className="h-8 w-8 text-zinc-600" />
            <p className="mt-3 text-sm font-medium text-zinc-200">No scans uploaded yet</p>
            <p className="mt-1 max-w-md text-xs text-zinc-500">
              Create a project and run <code className="font-mono text-zinc-300">vanguard scan ./project</code> from
              the local CLI to ingest Semgrep, Trivy, and Gitleaks findings.
            </p>
            <button
              type="button"
              onClick={() => onNavigate('settings')}
              className="mt-4 rounded-lg border border-[#222630] bg-[#0A0B0E] px-3.5 py-2 text-xs font-medium text-zinc-200 hover:bg-[#161921]"
            >
              Configure CLI token
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-[#222630] bg-[#0D0F14] text-xs font-medium text-zinc-400">
                  <th className="px-5 py-3">Project</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Commit</th>
                  <th className="px-4 py-3">Severities</th>
                  <th className="px-4 py-3">Analyzers</th>
                  <th className="px-4 py-3 text-right">Started</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#222630]">
                {summary.recent_scans.map((scan) => (
                  <tr
                    key={scan.id}
                    onClick={() => onSelectScan(scan.id)}
                    className="cursor-pointer transition hover:bg-[#161921]"
                  >
                    <td className="px-5 py-3.5">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelectProject(scan.project_id);
                        }}
                        className="font-medium text-zinc-100 hover:text-[#F05032]"
                      >
                        {scan.project_name || scan.project_id.slice(0, 8)}
                      </button>
                      <p className="font-mono text-[11px] text-zinc-500">{scan.id.slice(0, 8)}</p>
                    </td>
                    <td className="px-4 py-3.5">
                      <ScanStatusBadge status={scan.status} />
                    </td>
                    <td className="px-4 py-3.5 font-mono text-xs text-zinc-400">
                      {scan.commit_hash ? scan.commit_hash.slice(0, 8) : '—'}
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex items-center gap-2 font-mono text-xs tabular-nums">
                        <span className="text-red-400">{scan.severity_counts.CRITICAL}C</span>
                        <span className="text-orange-400">{scan.severity_counts.HIGH}H</span>
                        <span className="text-yellow-300">{scan.severity_counts.MEDIUM}M</span>
                        <span className="text-blue-400">{scan.severity_counts.LOW}L</span>
                      </div>
                    </td>
                    <td className="px-4 py-3.5">
                      <div className="flex flex-wrap gap-1">
                        {scan.tools.map((t) => (
                          <span
                            key={t.id}
                            className={`rounded border px-1.5 py-0.5 font-mono text-[11px] ${
                              t.status === 'COMPLETED'
                                ? 'border-emerald-500/25 bg-emerald-500/10 text-emerald-400'
                                : 'border-red-500/25 bg-red-500/10 text-red-400'
                            }`}
                          >
                            {t.tool_name}
                          </span>
                        ))}
                      </div>
                    </td>
                    <td className="px-4 py-3.5 text-right font-mono text-xs text-zinc-400 tabular-nums">
                      {new Date(scan.started_at).toLocaleString()}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {summary && summary.open_findings > 0 ? (
        <div className="flex items-center justify-between rounded-xl border border-[#F05032]/25 bg-[#F05032]/5 px-5 py-3.5">
          <div className="flex items-center gap-3">
            <ShieldAlert className="h-5 w-5 text-[#F05032]" />
            <p className="text-sm text-zinc-200">
              You have <strong className="tabular-nums">{summary.open_findings}</strong> active findings
              awaiting triage.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('findings')}
            className="rounded-lg bg-[#F05032] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#DC4225]"
          >
            Review findings
          </button>
        </div>
      ) : null}
    </div>
  );
};
