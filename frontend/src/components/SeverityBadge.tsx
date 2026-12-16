import React from 'react';
import type { Severity } from '../types';

const STYLES: Record<Severity, { bg: string; text: string; dot: string; label: string }> = {
  CRITICAL: {
    bg: 'bg-red-500/12 border-red-500/30',
    text: 'text-red-400',
    dot: 'bg-red-500',
    label: 'Critical',
  },
  HIGH: {
    bg: 'bg-orange-500/12 border-orange-500/30',
    text: 'text-orange-400',
    dot: 'bg-orange-500',
    label: 'High',
  },
  MEDIUM: {
    bg: 'bg-yellow-500/12 border-yellow-500/30',
    text: 'text-yellow-300',
    dot: 'bg-yellow-400',
    label: 'Medium',
  },
  LOW: {
    bg: 'bg-blue-500/12 border-blue-500/30',
    text: 'text-blue-400',
    dot: 'bg-blue-500',
    label: 'Low',
  },
  INFO: {
    bg: 'bg-zinc-500/15 border-zinc-600/40',
    text: 'text-zinc-300',
    dot: 'bg-zinc-400',
    label: 'Info',
  },
  UNKNOWN: {
    bg: 'bg-zinc-500/10 border-zinc-700/50',
    text: 'text-zinc-400',
    dot: 'bg-zinc-500',
    label: 'Unknown',
  },
};

export const SeverityBadge: React.FC<{ severity: Severity }> = ({ severity }) => {
  const cfg = STYLES[severity] || STYLES.UNKNOWN;
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium ${cfg.bg} ${cfg.text}`}
    >
      <span className={`h-1.5 w-1.5 rounded-full ${cfg.dot}`} aria-hidden="true" />
      {cfg.label}
    </span>
  );
};
