import React from 'react';
import type { FindingStatus, ScanStatus, ToolStatus } from '../types';

const SCAN_STYLES: Record<ScanStatus | ToolStatus, string> = {
  COMPLETED: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/30',
  PARTIAL: 'bg-amber-500/12 text-amber-300 border-amber-500/30',
  FAILED: 'bg-red-500/12 text-red-400 border-red-500/30',
  RUNNING: 'bg-sky-500/12 text-sky-400 border-sky-500/30',
  PENDING: 'bg-zinc-500/15 text-zinc-300 border-zinc-600/40',
  SKIPPED: 'bg-zinc-500/10 text-zinc-400 border-zinc-700/40',
};

const FINDING_STYLES: Record<FindingStatus, string> = {
  OPEN: 'bg-zinc-800 text-zinc-200 border-zinc-700',
  CONFIRMED: 'bg-[#F05032]/15 text-[#FF7A61] border-[#F05032]/35',
  RESOLVED: 'bg-emerald-500/12 text-emerald-400 border-emerald-500/30',
  IGNORED: 'bg-zinc-800/70 text-zinc-400 border-zinc-700/60',
};

const LABEL_MAP: Record<string, string> = {
  COMPLETED: 'Completed',
  PARTIAL: 'Partial',
  FAILED: 'Failed',
  RUNNING: 'Running',
  PENDING: 'Pending',
  SKIPPED: 'Skipped',
  OPEN: 'Open',
  CONFIRMED: 'Confirmed',
  RESOLVED: 'Resolved',
  IGNORED: 'Ignored',
};

export const ScanStatusBadge: React.FC<{ status: ScanStatus | ToolStatus }> = ({ status }) => (
  <span
    className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs font-medium ${
      SCAN_STYLES[status] || SCAN_STYLES.PENDING
    }`}
  >
    {status === 'RUNNING' ? (
      <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-sky-400" aria-hidden="true" />
    ) : null}
    {LABEL_MAP[status] || status}
  </span>
);

export const FindingStatusBadge: React.FC<{ status: FindingStatus }> = ({ status }) => (
  <span
    className={`inline-flex items-center rounded-md border px-2 py-0.5 text-xs font-medium ${
      FINDING_STYLES[status] || FINDING_STYLES.OPEN
    }`}
  >
    {LABEL_MAP[status] || status}
  </span>
);
