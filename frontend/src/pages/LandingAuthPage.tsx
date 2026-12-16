import React, { useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  EyeOff,
  GitCompare,
  Github,
  Lock,
  Mail,
  ShieldCheck,
  Sparkles,
  Terminal,
  User as UserIcon,
} from 'lucide-react';
import { api, ApiError, setStoredToken } from '../api/client';
import type { User } from '../types';
import { AnimatedVanguardBrand } from '../components/AnimatedVanguardBrand';
import { VanguardLogo } from '../components/VanguardLogo';
import { type Lang, translations } from '../i18n/translations';

interface LandingAuthPageProps {
  onAuthenticated: (user: User) => void;
  lang: Lang;
  onLangChange: (lang: Lang) => void;
}

export const LandingAuthPage: React.FC<LandingAuthPageProps> = ({
  onAuthenticated,
  lang,
  onLangChange,
}) => {
  const t = translations[lang];

  const [stageMode, setStageMode] = useState<'obsidian' | 'blueprint'>('obsidian');
  const [pipelineStep, setPipelineStep] = useState<0 | 1 | 2>(0);
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const resp =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register(email, password, fullName);
      setStoredToken(resp.access_token);
      onAuthenticated(resp.user);
    } catch (err) {
      setError(
        err instanceof ApiError
          ? err.message
          : lang === 'ru'
            ? 'Ошибка подключения к серверу Vanguard.'
            : 'Authentication failed. Check server connection.',
      );
    } finally {
      setLoading(false);
    }
  };

  const handleDemoLogin = async () => {
    setError(null);
    setDemoLoading(true);
    try {
      const resp = await api.demoLogin();
      setStoredToken(resp.access_token);
      onAuthenticated(resp.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Demo login unavailable');
    } finally {
      setDemoLoading(false);
    }
  };

  const pipelineCards =
    lang === 'ru'
      ? [
          {
            badge: '1 · Scanner Engine',
            title: 'Локальная оркестрация Semgrep, Trivy и Gitleaks',
            desc: 'Независимые адаптеры запускаются локально через subprocess (shell=False). Сбой одного инструмента переводит скан в PARTIAL, не блокируя остальные проверки.',
            code: `$ vanguard scan ./payments-core --tools semgrep,trivy,gitleaks\n[COMPLETED] semgrep  v1.95.0   4 findings   1040 ms\n[COMPLETED] trivy    v0.57.1   2 findings   1380 ms\n[COMPLETED] gitleaks v8.21.2   1 finding     275 ms`,
          },
          {
            badge: '2 · Masker & Fingerprint',
            title: 'Локальное маскирование секретов до отправки',
            desc: 'Найденные ключи AWS, GitHub, JWT, приватные ключи и пароли БД вырезаются на машине разработчика. SHA-256 fingerprint строится без участия секретных значений.',
            code: `# До отправки (локальная память CLI):\nMatch: "AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE"\n\n# Отправляется в Vanguard API (HTTPS):\nTitle: "Hardcoded Secret Detected (aws-access-token)"\nDesc:  "Identified AWS Key [REDACTED_AWS_KEY]. Redacted locally."\nFP:    "8f3c9b1e44d20a7c91e6b4f02d15a8e7c441209f..."`,
          },
          {
            badge: '3 · Triage, Diff & SARIF',
            title: 'Сравнение коммитов, история статусов и SARIF 2.1.0',
            desc: 'Автоматический расчёт новых, устранённых и сохраняющихся уязвимостей между коммитами, аудит-лог изменений статусов и экспорт в GitHub SARIF 2.1.0.',
            code: `GET /api/v1/scans/7b10d4a2/compare?with=8f4a21c9\n{\n  "new_count": 1,        // + TLS verify=False (MEDIUM)\n  "resolved_count": 1,   // - AWS Access Key (CRITICAL)\n  "persisting_count": 4,\n  "severity_delta": { "CRITICAL": -1, "MEDIUM": +1 }\n}`,
          },
        ]
      : [
          {
            badge: '1 · Scanner Engine',
            title: 'Fault-isolated local Semgrep, Trivy & Gitleaks execution',
            desc: 'Dedicated adapters execute via subprocess (shell=False). If one binary fails or times out, the scan transitions to PARTIAL without halting sibling analyzers.',
            code: `$ vanguard scan ./payments-core --tools semgrep,trivy,gitleaks\n[COMPLETED] semgrep  v1.95.0   4 findings   1040 ms\n[COMPLETED] trivy    v0.57.1   2 findings   1380 ms\n[COMPLETED] gitleaks v8.21.2   1 finding     275 ms`,
          },
          {
            badge: '2 · Masker & Fingerprint',
            title: 'Double-layer secret redaction before HTTPS upload',
            desc: 'AWS keys, GitHub tokens, JWTs, PEM keys, and DB credentials are scrubbed locally. Deterministic SHA-256 fingerprints never incorporate secret values.',
            code: `# Raw local Gitleaks match (never transmitted):\nMatch: "AWS_ACCESS_KEY_ID=AKIAIOSFODNN7EXAMPLE"\n\n# Sanitized payload sent to Vanguard API:\nTitle: "Hardcoded Secret Detected (aws-access-token)"\nDesc:  "Identified AWS Key [REDACTED_AWS_KEY]. Redacted locally."\nFP:    "8f3c9b1e44d20a7c91e6b4f02d15a8e7c441209f..."`,
          },
          {
            badge: '3 · Triage, Diff & SARIF',
            title: 'Commit-to-commit diffing, audit trail & SARIF 2.1.0',
            desc: 'Track new, persisting, and resolved findings across commits, record status transition comments, and export compliant JSON & SARIF 2.1.0 reports.',
            code: `GET /api/v1/scans/7b10d4a2/compare?with=8f4a21c9\n{\n  "new_count": 1,        // + TLS verify=False (MEDIUM)\n  "resolved_count": 1,   // - AWS Access Key (CRITICAL)\n  "persisting_count": 4,\n  "severity_delta": { "CRITICAL": -1, "MEDIUM": +1 }\n}`,
          },
        ];

  return (
    <div className="vg-ambient-shell min-h-[100dvh] bg-[#0A0B0E] text-[#F4F4F5]">
      {/* Top Header */}
      <header className="border-b border-[#222630]/80 bg-[#0A0B0E]/85 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
          <VanguardLogo className="h-7 w-auto" variant="dark" />

          <div className="flex items-center gap-3">
            <div className="inline-flex rounded-lg border border-[#222630] bg-[#111318] p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => onLangChange('ru')}
                className={`rounded-md px-2.5 py-1 transition ${
                  lang === 'ru' ? 'bg-[#161921] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                RU
              </button>
              <button
                type="button"
                onClick={() => onLangChange('en')}
                className={`rounded-md px-2.5 py-1 transition ${
                  lang === 'en' ? 'bg-[#161921] text-white' : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                EN
              </button>
            </div>

            <a
              href="https://github.com/phant0mcyber01-hud/Vanguard"
              target="_blank"
              rel="noreferrer"
              className="hidden items-center gap-1.5 rounded-lg border border-[#222630] bg-[#111318] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-zinc-600 hover:text-white sm:inline-flex"
            >
              <Github className="h-3.5 w-3.5" />
              <span>GitHub</span>
            </a>

            <button
              type="button"
              onClick={handleDemoLogin}
              disabled={demoLoading}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-3.5 py-1.5 text-xs font-medium text-white transition hover:bg-[#DC4225] disabled:opacity-50"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>{demoLoading ? '...' : lang === 'ru' ? 'Демо-вход' : 'Live Demo'}</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Split Grid: Choreographed Brand Hero + Auth Console */}
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8 lg:py-12">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Left Column (7 cols): Animated Vector Stage + Interactive Pipeline */}
          <div className="space-y-6 lg:col-span-7">
            <AnimatedVanguardBrand
              mode={stageMode}
              onModeChange={setStageMode}
              replayLabel={t.replayAnim}
            />

            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
                {t.brandTagline}
              </h1>
              <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-zinc-400">
                {t.heroLead}
              </p>

              <div className="mt-5 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={handleDemoLogin}
                  disabled={demoLoading}
                  className="inline-flex items-center gap-2 rounded-lg bg-[#F05032] px-4 py-2.5 text-sm font-medium text-white shadow-lg shadow-[#F05032]/20 transition hover:bg-[#DC4225] disabled:opacity-50"
                >
                  <span>{demoLoading ? t.launchingDemo : t.launchDemo}</span>
                  <ArrowRight className="h-4 w-4" />
                </button>

                <div className="flex flex-wrap items-center gap-2 font-mono text-xs text-zinc-400">
                  <span className="rounded-md border border-[#222630] bg-[#111318] px-2.5 py-1.5">
                    Semgrep SAST
                  </span>
                  <span className="rounded-md border border-[#222630] bg-[#111318] px-2.5 py-1.5">
                    Trivy SCA &amp; IaC
                  </span>
                  <span className="rounded-md border border-[#222630] bg-[#111318] px-2.5 py-1.5">
                    Gitleaks Secrets
                  </span>
                  <span className="rounded-md border border-[#222630] bg-[#111318] px-2.5 py-1.5">
                    SARIF 2.1.0
                  </span>
                </div>
              </div>
            </div>

            {/* Interactive 3-step Architecture Explorer */}
            <div className="rounded-xl border border-[#222630] bg-[#111318] p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-zinc-200">{t.pipelineTitle}</span>
                <div className="flex flex-wrap gap-1.5">
                  {pipelineCards.map((step, idx) => (
                    <button
                      key={step.badge}
                      type="button"
                      onClick={() => setPipelineStep(idx as 0 | 1 | 2)}
                      className={`rounded-lg border px-2.5 py-1 font-mono text-[11px] transition ${
                        pipelineStep === idx
                          ? 'border-[#F05032] bg-[#F05032]/15 text-white'
                          : 'border-[#222630] bg-[#0A0B0E] text-zinc-400 hover:text-zinc-200'
                      }`}
                    >
                      {step.badge}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-4">
                <h2 className="text-sm font-semibold text-zinc-100">
                  {pipelineCards[pipelineStep].title}
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-zinc-400">
                  {pipelineCards[pipelineStep].desc}
                </p>
                <pre className="mt-3 overflow-x-auto rounded-lg border border-[#222630] bg-[#0A0B0E] p-3.5 font-mono text-xs leading-relaxed text-zinc-300">
                  {pipelineCards[pipelineStep].code}
                </pre>
              </div>
            </div>
          </div>

          {/* Right Column (5 cols): Auth Card + Security Guarantees */}
          <div className="space-y-4 lg:col-span-5">
            <div className="rounded-2xl border border-[#222630] bg-[#111318] p-6 shadow-2xl">
              <div className="mb-5 grid grid-cols-2 rounded-lg border border-[#222630] bg-[#0A0B0E] p-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('login');
                    setError(null);
                  }}
                  className={`rounded-md py-2 text-xs font-medium transition ${
                    mode === 'login' ? 'bg-[#161921] text-white' : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t.signInTab}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode('register');
                    setError(null);
                  }}
                  className={`rounded-md py-2 text-xs font-medium transition ${
                    mode === 'register'
                      ? 'bg-[#161921] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {t.registerTab}
                </button>
              </div>

              {error ? (
                <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
                  {error}
                </div>
              ) : null}

              <form onSubmit={handleSubmit} className="space-y-4">
                {mode === 'register' ? (
                  <div>
                    <label
                      htmlFor="auth-name"
                      className="mb-1.5 block text-xs font-medium text-zinc-300"
                    >
                      {t.fullName}
                    </label>
                    <div className="relative">
                      <UserIcon
                        className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-name"
                        type="text"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder="Alex Mercer"
                        autoComplete="name"
                        className="w-full pl-10 pr-3 py-2.5"
                      />
                    </div>
                  </div>
                ) : null}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    {t.email}
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="demo@vanguard.security"
                      autoComplete="username"
                      inputMode="email"
                      autoCapitalize="none"
                      autoCorrect="off"
                      className="w-full pl-10 pr-3 py-2.5"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    {t.password}
                  </label>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-password"
                      type="password"
                      required
                      minLength={mode === 'register' ? 8 : 1}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'register' ? '8+ characters' : '••••••••••••'}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      className="w-full pl-10 pr-3 py-2.5"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={loading}
                  className="w-full rounded-lg bg-[#F05032] py-2.5 text-sm font-medium text-white transition hover:bg-[#DC4225] disabled:opacity-50"
                >
                  {loading
                    ? t.authenticating
                    : mode === 'login'
                      ? t.signInBtn
                      : t.createAccountBtn}
                </button>
              </form>

              <div className="my-4 flex items-center gap-3 text-xs text-zinc-500">
                <div className="h-px flex-1 bg-[#222630]" />
                <span>{lang === 'ru' ? 'или мгновенный стенд' : 'or instant evaluation'}</span>
                <div className="h-px flex-1 bg-[#222630]" />
              </div>

              <button
                type="button"
                onClick={handleDemoLogin}
                disabled={demoLoading}
                className="flex w-full items-center justify-center gap-2 rounded-lg border border-[#F05032]/35 bg-[#F05032]/10 py-2.5 text-xs font-medium text-[#FF8A73] transition hover:bg-[#F05032]/20 disabled:opacity-50"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>{demoLoading ? t.launchingDemo : t.launchDemo}</span>
              </button>

              <p className="mt-4 text-center text-xs text-zinc-500">{t.zeroSourceGuarantee}</p>
            </div>

            {/* Security Guarantees Mini-Grid */}
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="rounded-xl border border-[#222630] bg-[#111318] p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                  <EyeOff className="h-4 w-4 text-[#F05032]" />
                  <span>{lang === 'ru' ? 'Zero Source Upload' : 'Zero Source Upload'}</span>
                </div>
                <p className="mt-1.5 text-xs text-zinc-500">
                  {lang === 'ru'
                    ? 'Исходники остаются локально; секреты редактируются до HTTPS.'
                    : 'Code stays local; secrets are scrubbed prior to HTTPS ingestion.'}
                </p>
              </div>

              <div className="rounded-xl border border-[#222630] bg-[#111318] p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                  <ShieldCheck className="h-4 w-4 text-emerald-400" />
                  <span>{lang === 'ru' ? 'Scoped CLI Tokens' : 'Scoped CLI Tokens'}</span>
                </div>
                <p className="mt-1.5 text-xs text-zinc-500">
                  {lang === 'ru'
                    ? 'Отдельные SHA-256 токены vg_cli_... с ограниченными правами.'
                    : 'Dedicated SHA-256 hashed vg_cli_... tokens with strict scopes.'}
                </p>
              </div>

              <div className="rounded-xl border border-[#222630] bg-[#111318] p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                  <GitCompare className="h-4 w-4 text-sky-400" />
                  <span>{lang === 'ru' ? 'Fingerprint Diff' : 'Fingerprint Diff'}</span>
                </div>
                <p className="mt-1.5 text-xs text-zinc-500">
                  {lang === 'ru'
                    ? 'Детерминированное сравнение новых и закрытых находок.'
                    : 'Deterministic tracking of new, persisting & resolved findings.'}
                </p>
              </div>

              <div className="rounded-xl border border-[#222630] bg-[#111318] p-4">
                <div className="flex items-center gap-2 text-xs font-medium text-zinc-200">
                  <Terminal className="h-4 w-4 text-amber-400" />
                  <span>{lang === 'ru' ? 'Безопасный запуск' : 'Safe Execution'}</span>
                </div>
                <p className="mt-1.5 text-xs text-zinc-500">
                  {lang === 'ru'
                    ? 'Изоляция процессов с shell=False и контролем таймаутов.'
                    : 'Process isolation with shell=False and strict timeouts.'}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-[#222630] bg-[#111318] px-4 py-3 text-xs text-zinc-400">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
              <span className="font-mono text-[11px]">
                pip install -e cli &amp;&amp; vanguard scan ./project
              </span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
