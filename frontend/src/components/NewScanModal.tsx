import React, { useEffect, useState } from 'react';
import { Check, Copy, Play, Terminal } from 'lucide-react';
import { api } from '../api/client';
import type { Project } from '../types';
import { Modal } from './Modal';
import type { Lang } from '../i18n/translations';
import { useToast } from './Toast';

interface NewScanModalProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  onScanCompleted: (scanId: string) => void;
}

export const NewScanModal: React.FC<NewScanModalProps> = ({
  open,
  onClose,
  lang,
  onScanCompleted,
}) => {
  const { pushToast } = useToast();
  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState('');
  const [tab, setTab] = useState<'cli' | 'simulate'>('simulate');
  const [copied, setCopied] = useState(false);
  const [running, setRunning] = useState(false);
  const [logs, setLogs] = useState<string[]>([]);

  useEffect(() => {
    if (!open) return;
    setLogs([]);
    setRunning(false);
    api.listProjects().then((list) => {
      setProjects(list);
      if (list.length > 0 && !projectId) {
        setProjectId(list[0].id);
      }
    });
  }, [open]);

  const cliSnippet = projectId
    ? `vanguard scan ./repo --project-id ${projectId} --tools semgrep,trivy,gitleaks`
    : 'vanguard scan ./repo --tools semgrep,trivy,gitleaks';

  const runSimulatedScan = async () => {
    setRunning(true);
    setLogs([]);

    const pushLog = (line: string) => setLogs((prev) => [...prev, line]);
    const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

    try {
      let targetProjectId = projectId;
      if (!targetProjectId) {
        const created = await api.createProject({
          name: 'demo-service',
          repository_name: 'vanguard-sec/demo-service',
          description: 'Auto-created target for Vanguard CLI audit simulation',
          branch: 'main',
        });
        targetProjectId = created.id;
        setProjectId(created.id);
      }

      const commitHash = Math.random().toString(16).slice(2, 10) + 'e49b';
      pushLog(`$ vanguard scan ./demo-project --project-id ${targetProjectId.slice(0, 8)}...`);
      await wait(260);
      pushLog(`[git] Detected branch=main commit=${commitHash} (shell=False)`);
      await wait(320);

      const scan = await api.createScan(targetProjectId, {
        commit_hash: commitHash,
        branch: 'main',
        tools: ['semgrep', 'trivy', 'gitleaks'],
      });

      pushLog(`[semgrep] Running SAST ruleset (python/owasp-top-ten)...`);
      await wait(380);
      pushLog(`[semgrep] COMPLETED in 920 ms -> 2 findings`);

      pushLog(`[trivy] Scanning dependencies & Dockerfile misconfigurations...`);
      await wait(380);
      pushLog(`[trivy] COMPLETED in 1180 ms -> 2 findings`);

      pushLog(`[gitleaks] Scanning repository secrets (--redact)...`);
      await wait(340);
      pushLog(`[masker] Redacted 1 AWS key locally -> [REDACTED_AWS_KEY]`);
      pushLog(`[upload] POST /api/v1/scans/${scan.id.slice(0, 8)}/results (Idempotency-Key=${scan.id.slice(0, 12)})`);

      const finalized = await api.submitScanResults(
        scan.id,
        {
          commit_hash: commitHash,
          branch: 'main',
          idempotency_key: `sim-${scan.id}`,
          tools: [
            { tool_name: 'semgrep', tool_version: '1.95.0', status: 'COMPLETED', duration_ms: 920 },
            { tool_name: 'trivy', tool_version: '0.57.1', status: 'COMPLETED', duration_ms: 1180 },
            { tool_name: 'gitleaks', tool_version: '8.21.2', status: 'COMPLETED', duration_ms: 240 },
          ],
          findings: [
            {
              tool: 'semgrep',
              rule_id: 'python.lang.security.audit.formatted-sql-query',
              title: 'SQL Injection via unparameterized f-string query',
              description: 'User-controlled parameter interpolated directly into SQLite cursor.execute().',
              raw_severity: 'ERROR',
              severity: 'CRITICAL',
              file_path: 'demo-project/app.py',
              line_start: 12,
              line_end: 13,
              recommendation: 'Replace string formatting with parameterized SQL placeholders (?).',
            },
            {
              tool: 'semgrep',
              rule_id: 'python.lang.security.audit.eval-detected',
              title: 'Dynamic code execution via builtin eval()',
              description: 'Untrusted expression evaluated with eval(), enabling arbitrary Python code execution.',
              raw_severity: 'ERROR',
              severity: 'HIGH',
              file_path: 'demo-project/app.py',
              line_start: 23,
              line_end: 23,
              recommendation: 'Use ast.literal_eval() or an explicit safe parser.',
            },
            {
              tool: 'trivy',
              rule_id: 'CVE-2023-45803',
              title: 'urllib3: Request body not stripped after redirect',
              description: 'Legacy urllib3 1.26.4 retains request body across HTTP redirect.',
              raw_severity: 'HIGH',
              severity: 'HIGH',
              file_path: 'demo-project/requirements.txt',
              line_start: 2,
              line_end: 2,
              recommendation: 'Upgrade urllib3 to >= 2.2.2.',
            },
            {
              tool: 'trivy',
              rule_id: 'DS002',
              title: 'Dockerfile runs container as root user',
              description: 'Missing non-root USER instruction in container build definition.',
              raw_severity: 'MEDIUM',
              severity: 'MEDIUM',
              file_path: 'demo-project/Dockerfile',
              line_start: 2,
              line_end: 6,
              recommendation: 'Add USER appuser prior to CMD.',
            },
            {
              tool: 'gitleaks',
              rule_id: 'aws-access-token',
              title: 'Hardcoded Secret Detected (aws-access-token)',
              description: 'AWS Access Key ID detected ([REDACTED_AWS_KEY]). Secret material redacted locally before upload.',
              raw_severity: 'CRITICAL',
              severity: 'CRITICAL',
              file_path: 'demo-project/config.env.example',
              line_start: 3,
              line_end: 3,
              recommendation: 'Rotate IAM credential immediately and load from secret manager.',
            },
          ],
        },
        `sim-${scan.id}`,
      );

      await wait(300);
      pushToast(
        lang === 'ru'
          ? `Сканирование завершено: ${finalized.total_findings} находок сохранено`
          : `Scan completed: ${finalized.total_findings} findings ingested`,
        'success',
      );
      onClose();
      onScanCompleted(finalized.id);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Simulation failed', 'error');
      setRunning(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={lang === 'ru' ? 'Запуск сканирования безопасности' : 'Launch Security Scan'}
      subtitle={
        lang === 'ru'
          ? 'Локальный запуск через Vanguard CLI или интерактивная демонстрация конвейера'
          : 'Run locally via Vanguard CLI or simulate an end-to-end CLI ingestion'
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 rounded-lg border border-[#222630] bg-[#0A0B0E] p-1">
          <button
            type="button"
            onClick={() => setTab('simulate')}
            className={`rounded-md py-1.5 text-xs font-medium transition ${
              tab === 'simulate' ? 'bg-[#161921] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {lang === 'ru' ? 'Демо-симулятор CLI' : 'Interactive CLI Simulator'}
          </button>
          <button
            type="button"
            onClick={() => setTab('cli')}
            className={`rounded-md py-1.5 text-xs font-medium transition ${
              tab === 'cli' ? 'bg-[#161921] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {lang === 'ru' ? 'Локальный терминал CLI' : 'Local Terminal CLI'}
          </button>
        </div>

        <div>
          <label htmlFor="scan-target-proj" className="mb-1.5 block text-xs font-medium text-zinc-300">
            {lang === 'ru' ? 'Целевой проект' : 'Target project'}
          </label>
          <select
            id="scan-target-proj"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
            className="w-full text-xs"
          >
            {projects.length === 0 ? (
              <option value="">
                {lang === 'ru' ? 'Будет создан demo-service' : 'Auto-create demo-service'}
              </option>
            ) : (
              projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} ({p.repository_name})
                </option>
              ))
            )}
          </select>
        </div>

        {tab === 'cli' ? (
          <div className="space-y-3">
            <p className="text-xs text-zinc-400">
              {lang === 'ru'
                ? 'Выполните команду в корне вашего проекта. Исходный код не загружается на сервер:'
                : 'Run this command in your repository root. Source code never leaves your workstation:'}
            </p>
            <div className="flex items-center justify-between gap-2 rounded-lg border border-[#222630] bg-[#0A0B0E] p-3">
              <code className="overflow-x-auto font-mono text-xs text-zinc-200">{cliSnippet}</code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(cliSnippet);
                  setCopied(true);
                  pushToast(lang === 'ru' ? 'Команда скопирована' : 'CLI command copied', 'info');
                  setTimeout(() => setCopied(false), 1800);
                }}
                aria-label="Copy CLI command"
                className="shrink-0 rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-white"
              >
                {copied ? <Check className="h-4 w-4 text-emerald-400" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-xs text-zinc-400">
              {lang === 'ru'
                ? 'Симулирует локальный прогон Semgrep + Trivy + Gitleaks на demo-project с маскированием секретов и реальной записью в API:'
                : 'Simulates a local Semgrep + Trivy + Gitleaks pass on demo-project with secret masking and real API ingestion:'}
            </p>

            {logs.length > 0 ? (
              <div className="max-h-44 overflow-y-auto rounded-lg border border-[#222630] bg-[#0A0B0E] p-3 font-mono text-[11px] leading-relaxed text-zinc-300">
                {logs.map((line, i) => (
                  <div key={i} className={line.includes('REDACTED') ? 'text-[#FF8A73]' : line.includes('COMPLETED') ? 'text-emerald-400' : ''}>
                    {line}
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex items-center gap-2 rounded-lg border border-[#222630] bg-[#0A0B0E] px-3 py-2.5 font-mono text-xs text-zinc-500">
                <Terminal className="h-3.5 w-3.5 text-[#F05032]" />
                <span>semgrep · trivy · gitleaks --redact</span>
              </div>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                disabled={running}
                className="rounded-lg border border-[#222630] bg-[#0A0B0E] px-3.5 py-2 text-xs font-medium text-zinc-300 hover:bg-[#161921]"
              >
                {lang === 'ru' ? 'Отмена' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={running}
                onClick={runSimulatedScan}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-4 py-2 text-xs font-medium text-white hover:bg-[#DC4225] disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                <span>
                  {running
                    ? lang === 'ru'
                      ? 'Выполняется аудит...'
                      : 'Running analyzers...'
                    : lang === 'ru'
                      ? 'Запустить демо-скан'
                      : 'Run demo scan'}
                </span>
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
