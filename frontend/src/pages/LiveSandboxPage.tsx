import React, { useEffect, useState } from 'react';
import { CheckCircle2, Code2, EyeOff, ShieldAlert, Sparkles, Wand2 } from 'lucide-react';
import { api } from '../api/client';
import type { InstantAuditResult, RichInlineFinding } from '../types';
import type { Lang } from '../i18n/translations';
import { SeverityBadge } from '../components/SeverityBadge';
import { useToast } from '../components/Toast';

interface LiveSandboxPageProps {
  lang: Lang;
}

const SANDBOX_TEMPLATES: { label: string; filename: string; code: string }[] = [
  {
    label: 'Python AST (SQLi + Shell + Secret)',
    filename: 'mercer_protocol.py',
    code: `# BLACKWATCH // GENTEK SECURITY AUDIT SANDBOX
import sqlite3
import subprocess

AWS_TOKEN = "AKIAIOSFODNN7EXAMPLE"

def lookup_subject(codename: str):
    conn = sqlite3.connect(":memory:")
    query = f"SELECT id, clearance FROM subjects WHERE codename = '{codename}'"
    return conn.execute(query).fetchall()

def ping_node(target_host: str):
    return subprocess.check_output(f"ping -c 1 {target_host}", shell=True)
`,
  },
  {
    label: 'TypeScript / Node (XSS + Exec)',
    filename: 'handler.ts',
    code: `import { execSync } from 'child_process';

export function renderBanner(el: HTMLElement, rawHtml: string, tag: string) {
  el.innerHTML = rawHtml;
  const rev = execSync('git describe --tags ' + tag);
  return eval('(' + rev.toString() + ')');
}
`,
  },
  {
    label: 'Supply-Chain CVEs (requirements.txt)',
    filename: 'requirements.txt',
    code: `Django==3.2.12
PyYAML==5.3.1
urllib3==1.26.4
cryptography==41.0.1
`,
  },
  {
    label: 'Advanced AppSec (SSRF + JWT + SSTI + XXE)',
    filename: 'gateway_api.py',
    code: `import jwt
import random
import requests
import tarfile
from xml.etree import ElementTree as ET
from flask import render_template_string

def fetch_webhook(target_url: str, raw_xml: str, token: str):
    claims = jwt.decode(token, options={"verify_signature": False})
    resp = requests.get(target_url)
    root = ET.fromstring(raw_xml)
    otp_token = "".join(random.choice("0123456789") for _ in range(6))
    return render_template_string(claims["bio"])

def verify_webhook(provided_signature: str, expected_signature: str):
    return provided_signature == expected_signature

def unpack_backup(archive_path: str):
    with tarfile.open(archive_path) as tar:
        tar.extractall("/tmp/backups")
`,
  },
  {
    label: 'Cloud & CI/CD (GitHub Actions Pwn Request)',
    filename: '.github/workflows/pr-check.yml',
    code: `name: Unsafe PR Check
on: pull_request_target
permissions: write-all
jobs:
  greet:
    runs-on: ubuntu-latest
    steps:
      - run: echo "Reviewing PR: \${{ github.event.pull_request.title }}"
`,
  },
  {
    label: 'Dockerfile IaC Hardening',
    filename: 'Dockerfile',
    code: `FROM python:latest
WORKDIR /srv/app
COPY . .
CMD ["python", "server.py"]
`,
  },
];

export const LiveSandboxPage: React.FC<LiveSandboxPageProps> = ({ lang }) => {
  const { pushToast } = useToast();
  const [filename, setFilename] = useState(SANDBOX_TEMPLATES[0].filename);
  const [code, setCode] = useState(SANDBOX_TEMPLATES[0].code);
  const [audit, setAudit] = useState<InstantAuditResult | null>(null);
  const [showMasked, setShowMasked] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      api
        .instantAudit(filename, code)
        .then(setAudit)
        .catch(() => {});
    }, 160);
    return () => clearTimeout(timer);
  }, [filename, code]);

  const applySuggestedFix = (finding: RichInlineFinding) => {
    if (!finding.suggested_fix) return;
    const lines = code.split('\n');
    const idx = Math.max(0, finding.line_start - 1);
    if (idx < lines.length) {
      const indent = lines[idx].match(/^\s*/)?.[0] || '';
      const fixedLines = finding.suggested_fix
        .split('\n')
        .map((l) => `${indent}${l}`)
        .join('\n');
      lines[idx] = fixedLines;
      setCode(lines.join('\n'));
      pushToast(
        lang === 'ru'
          ? `Патч для ${finding.cwe} применён к строке ${finding.line_start}`
          : `Applied secure fix for ${finding.cwe} at line ${finding.line_start}`,
        'success',
      );
    }
  };

  return (
    <div className="vg-page-enter space-y-4">
      {/* Header & Template Switcher */}
      <div className="vg-panel flex flex-wrap items-center justify-between gap-3 rounded-xl p-3.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#F05032]/35 bg-[#F05032]/12 text-[#F05032]">
            <Code2 className="h-4 w-4" />
          </div>
          <div>
            <h1 className="text-sm font-semibold text-zinc-100">
              {lang === 'ru'
                ? 'Live Песочница Полиглот-Анализа (AST · SCA · IaC · Entropy)'
                : 'Real-Time Polyglot Security Sandbox (AST · SCA · IaC · Entropy)'}
            </h1>
            <p className="text-xs text-zinc-500">
              {lang === 'ru'
                ? 'Редактируйте код или манифесты слева — движок мгновенно находит уязвимости и предлагает авто-патчи'
                : 'Edit source code or manifests on the left — instant AST/CVE diagnostics and 1-click auto-patches'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {SANDBOX_TEMPLATES.map((tpl) => (
            <button
              key={tpl.filename}
              type="button"
              onClick={() => {
                setFilename(tpl.filename);
                setCode(tpl.code);
              }}
              className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition ${
                filename === tpl.filename
                  ? 'border-[#F05032]/60 bg-[#F05032]/15 text-white'
                  : 'border-[#1D212B] bg-[#0B0C10] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              {tpl.label}
            </button>
          ))}
        </div>
      </div>

      {/* Split Editor + Live Diagnostics */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Code Editor Pane */}
        <div className="vg-panel flex flex-col overflow-hidden rounded-xl lg:col-span-7">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1D212B] bg-[#0C0E13] px-3.5 py-2">
            <div className="flex items-center gap-2">
              <span className="text-[11px] text-zinc-500">File:</span>
              <input
                type="text"
                value={filename}
                onChange={(e) => setFilename(e.target.value)}
                spellCheck={false}
                aria-label="Sandbox filename"
                className="w-44 bg-[#090A0E] px-2 py-1 font-mono text-xs text-zinc-200"
              />
            </div>

            <button
              type="button"
              onClick={() => setShowMasked((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 font-mono text-[11px] transition ${
                showMasked
                  ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                  : 'border-[#1D212B] bg-[#090A0E] text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <EyeOff className="h-3 w-3" />
              <span>{showMasked ? 'Masked Wire View' : 'Show Redacted Output'}</span>
            </button>
          </div>

          {showMasked ? (
            <pre className="min-h-[430px] flex-1 overflow-auto bg-[#08090C] p-4 font-mono text-xs leading-6 text-emerald-300">
              {audit?.masked_preview || ''}
            </pre>
          ) : (
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              spellCheck={false}
              aria-label="Live security code editor"
              className="min-h-[430px] flex-1 resize-none rounded-none border-0 bg-[#08090C] p-4 font-mono text-xs leading-6 text-zinc-100 focus-visible:outline-none"
            />
          )}
        </div>

        {/* Live Diagnostics & Auto-Fix Pane */}
        <div className="vg-panel flex max-h-[500px] flex-col overflow-hidden rounded-xl lg:col-span-5">
          <div className="flex items-center justify-between border-b border-[#1D212B] bg-[#0C0E13] px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Sparkles className="h-3.5 w-3.5 text-[#F05032]" />
              <span className="text-xs font-semibold text-zinc-200">
                {lang === 'ru' ? 'Живая диагностика' : 'Live Diagnostics'} (
                {audit?.findings.length ?? 0})
              </span>
            </div>
            {audit ? (
              <span
                className={`rounded-md border px-2 py-0.5 font-mono text-xs font-semibold tabular-nums ${
                  audit.security_score >= 85
                    ? 'border-emerald-500/35 bg-emerald-500/10 text-emerald-400'
                    : 'border-[#F05032]/40 bg-[#F05032]/12 text-[#FF8A73]'
                }`}
              >
                Grade {audit.grade} · {audit.security_score}/100
              </span>
            ) : null}
          </div>

          <div className="flex-1 space-y-2.5 overflow-y-auto p-3.5">
            {!audit || audit.findings.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-16 text-center">
                <CheckCircle2 className="h-9 w-9 text-emerald-400" />
                <p className="mt-3 text-sm font-semibold text-zinc-100">
                  {lang === 'ru' ? 'Код чист — 100/100 (A+)' : 'Zero vulnerabilities — 100/100 (A+)'}
                </p>
                <p className="mt-1 max-w-xs text-xs text-zinc-500">
                  {lang === 'ru'
                    ? 'AST-анализатор, проверка CVE и детектор энтропии не обнаружили угроз.'
                    : 'AST taint checks, CVE advisories, and entropy secret detectors passed.'}
                </p>
              </div>
            ) : (
              audit.findings.map((f) => (
                <div
                  key={f.fingerprint}
                  className="rounded-xl border border-[#222633] bg-[#0B0D12] p-3.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <SeverityBadge severity={f.severity} />
                      <span className="font-mono text-[11px] text-[#FF8A73]">{f.cwe}</span>
                      {f.owasp ? (
                        <span className="rounded border border-[#242936] bg-[#12151E] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                          {f.owasp}
                        </span>
                      ) : null}
                    </div>
                    <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                      {lang === 'ru' ? `Строка ${f.line_start}` : `Line ${f.line_start}`}
                    </span>
                  </div>

                  <p className="mt-2 text-xs font-semibold text-zinc-100">{f.title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-zinc-400">{f.description}</p>

                  {f.attack_scenario ? (
                    <div className="mt-2 rounded-lg border border-amber-500/25 bg-amber-500/5 px-2.5 py-2 text-[11px] leading-relaxed text-amber-200/90">
                      <strong className="font-semibold text-amber-300">
                        {lang === 'ru' ? 'Сценарий атаки: ' : 'Exploit scenario: '}
                      </strong>
                      {f.attack_scenario}
                    </div>
                  ) : null}

                  {f.code_snippet ? (
                    <pre className="mt-2 overflow-x-auto rounded border border-[#1C202B] bg-[#07080B] px-2.5 py-1.5 font-mono text-[11px] text-zinc-300">
                      {f.code_snippet}
                    </pre>
                  ) : null}

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-[#181B24] pt-2">
                    <span className="flex items-center gap-1 font-mono text-[10px] text-zinc-500">
                      <ShieldAlert className="h-3 w-3 text-[#F05032]" />
                      {f.tool}
                    </span>
                    {f.suggested_fix ? (
                      <button
                        type="button"
                        onClick={() => applySuggestedFix(f)}
                        className="inline-flex items-center gap-1 rounded-md bg-[#F05032] px-2.5 py-1 text-[11px] font-medium text-white transition hover:bg-[#DC4225]"
                      >
                        <Wand2 className="h-3 w-3" />
                        <span>{lang === 'ru' ? 'Авто-патч строки' : 'Auto-patch line'}</span>
                      </button>
                    ) : null}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
