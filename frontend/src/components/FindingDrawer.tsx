import React, { useEffect, useState } from 'react';
import { Check, Clock, Copy, FileCode, Shield, Terminal, X } from 'lucide-react';
import type { Finding, FindingStatus } from '../types';
import { SeverityBadge } from './SeverityBadge';
import { FindingStatusBadge } from './StatusBadge';
import { useToast } from './Toast';

interface FindingDrawerProps {
  finding: Finding | null;
  onClose: () => void;
  onStatusChange: (findingId: string, status: FindingStatus, comment?: string) => Promise<void>;
}

const STATUS_OPTIONS: FindingStatus[] = ['OPEN', 'CONFIRMED', 'RESOLVED', 'IGNORED'];

export const FindingDrawer: React.FC<FindingDrawerProps> = ({
  finding,
  onClose,
  onStatusChange,
}) => {
  const { pushToast } = useToast();
  const [selectedStatus, setSelectedStatus] = useState<FindingStatus | null>(null);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);
  const [copiedFp, setCopiedFp] = useState(false);

  useEffect(() => {
    setSelectedStatus(null);
    setComment('');
  }, [finding?.id]);

  useEffect(() => {
    if (!finding) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [finding, onClose]);

  if (!finding) return null;

  const activeStatus = selectedStatus || finding.status;

  const handleSave = async () => {
    setSaving(true);
    try {
      await onStatusChange(finding.id, activeStatus, comment);
      setComment('');
      setSelectedStatus(null);
      pushToast(`Status updated to ${activeStatus}`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to update status', 'error');
    } finally {
      setSaving(false);
    }
  };

  const copyFingerprint = () => {
    navigator.clipboard.writeText(finding.fingerprint);
    setCopiedFp(true);
    pushToast('SHA-256 fingerprint copied', 'info');
    setTimeout(() => setCopiedFp(false), 1800);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/65 backdrop-blur-xs"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="Finding details"
    >
      <div
        className="vg-drawer-enter flex h-full w-full max-w-2xl flex-col border-l border-[#282D3A] bg-[#111318] shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-[#222630] px-6 py-5">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <SeverityBadge severity={finding.severity} />
              <FindingStatusBadge status={finding.status} />
              <span className="rounded border border-[#222630] bg-[#0A0B0E] px-2 py-0.5 font-mono text-xs text-zinc-300">
                {finding.tool}
              </span>
            </div>
            <h2 className="mt-2.5 text-lg font-semibold text-zinc-100">{finding.title}</h2>
            <p className="mt-1 font-mono text-xs text-zinc-400">{finding.rule_id}</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close finding details"
            className="rounded-lg p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
          {/* Technical Location & Metadata */}
          <div className="grid grid-cols-1 gap-3 rounded-xl border border-[#222630] bg-[#0A0B0E] p-4 sm:grid-cols-2">
            <div>
              <span className="text-xs text-zinc-500">File location</span>
              <div className="mt-1 flex items-center gap-1.5 break-all font-mono text-xs text-zinc-200">
                <FileCode className="h-3.5 w-3.5 shrink-0 text-[#F05032]" />
                <span>
                  {finding.file_path}
                  {finding.line_start ? `:${finding.line_start}` : ''}
                  {finding.line_end && finding.line_end !== finding.line_start
                    ? `-${finding.line_end}`
                    : ''}
                </span>
              </div>
            </div>
            <div>
              <span className="text-xs text-zinc-500">Analyzer severity mapping</span>
              <p className="mt-1 font-mono text-xs text-zinc-300">
                {finding.raw_severity} &rarr; {finding.severity}
              </p>
            </div>
            <div className="sm:col-span-2">
              <span className="text-xs text-zinc-500">Deterministic SHA-256 fingerprint</span>
              <div className="mt-1 flex items-center justify-between gap-2 rounded-lg border border-[#222630] bg-[#111318] px-2.5 py-1.5">
                <code className="truncate font-mono text-[11px] text-zinc-400">
                  {finding.fingerprint}
                </code>
                <button
                  type="button"
                  onClick={copyFingerprint}
                  aria-label="Copy fingerprint"
                  className="shrink-0 text-zinc-400 hover:text-zinc-100"
                >
                  {copiedFp ? (
                    <Check className="h-3.5 w-3.5 text-emerald-400" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          {/* Description */}
          <div>
            <h3 className="text-xs font-medium text-zinc-400">Technical description</h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-zinc-200">
              {finding.description || 'No additional description provided by the analyzer.'}
            </p>
          </div>

          {/* Recommendation */}
          {finding.recommendation ? (
            <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-4">
              <div className="flex items-center gap-2 text-xs font-medium text-emerald-400">
                <Shield className="h-4 w-4" />
                <span>Remediation recommendation</span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-zinc-200">{finding.recommendation}</p>
            </div>
          ) : null}

          {/* Triage Status Update */}
          <div className="rounded-xl border border-[#222630] bg-[#0A0B0E] p-4">
            <h3 className="text-xs font-medium text-zinc-300">Update triage status</h3>
            <div className="mt-3 flex flex-wrap gap-2">
              {STATUS_OPTIONS.map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setSelectedStatus(st)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition ${
                    activeStatus === st
                      ? 'border-[#F05032] bg-[#F05032]/15 text-white'
                      : 'border-[#222630] bg-[#111318] text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                  }`}
                >
                  {st}
                </button>
              ))}
            </div>
            <div className="mt-3">
              <textarea
                rows={2}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder="Optional audit note (e.g. verified false positive or scheduled patch)..."
                className="w-full text-sm placeholder:text-zinc-500"
              />
            </div>
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                disabled={saving || (activeStatus === finding.status && !comment.trim())}
                onClick={handleSave}
                className="rounded-lg bg-[#F05032] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#DC4225] disabled:cursor-not-allowed disabled:opacity-40"
              >
                {saving ? 'Saving...' : 'Save status'}
              </button>
            </div>
          </div>

          {/* Status History Timeline */}
          <div>
            <div className="flex items-center gap-2 text-xs font-medium text-zinc-400">
              <Clock className="h-3.5 w-3.5" />
              <span>Audit trail &amp; status history ({finding.status_history.length})</span>
            </div>
            {finding.status_history.length === 0 ? (
              <p className="mt-2 text-xs text-zinc-500">
                No status transitions recorded yet. First detected{' '}
                <span className="tabular-nums">
                  {new Date(finding.detected_at).toLocaleString()}
                </span>
                .
              </p>
            ) : (
              <ul className="mt-3 space-y-2.5 border-l border-[#222630] pl-4">
                {finding.status_history.map((h) => (
                  <li key={h.id} className="relative text-xs">
                    <span className="absolute -left-[21px] top-1.5 h-2 w-2 rounded-full bg-[#F05032]" />
                    <div className="flex flex-wrap items-center gap-1.5 text-zinc-200">
                      <span className="font-mono text-zinc-400">{h.old_status}</span>
                      <span className="text-zinc-500">&rarr;</span>
                      <span className="font-mono font-medium text-zinc-100">{h.new_status}</span>
                      <span className="ml-auto font-mono text-[11px] text-zinc-500 tabular-nums">
                        {new Date(h.changed_at).toLocaleString()}
                      </span>
                    </div>
                    {h.comment ? <p className="mt-1 text-zinc-400">{h.comment}</p> : null}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <div className="flex items-center gap-2 rounded-lg border border-[#222630] bg-[#0A0B0E] px-3 py-2 text-[11px] text-zinc-500">
            <Terminal className="h-3.5 w-3.5 text-zinc-400" />
            <span className="font-mono">Finding UUID: {finding.id}</span>
          </div>
        </div>
      </div>
    </div>
  );
};
