import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  EyeOff,
  FileSearch,
  FolderGit2,
  Github,
  Lock,
  Mail,
  Minus,
  ShieldCheck,
  Square,
  User as UserIcon,
  X,
} from 'lucide-react';
import { api, ApiError, setStoredToken } from '../api/client';
import type { User } from '../types';
import { AnimatedVanguardBrand } from '../components/AnimatedVanguardBrand';
import { VanguardLogo } from '../components/VanguardLogo';
import type { Lang } from '../i18n/translations';

interface LandingAuthPageProps {
  onAuthenticated: (user: User) => void;
  lang: Lang;
  onLangChange: (lang: Lang) => void;
}

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

export const LandingAuthPage: React.FC<LandingAuthPageProps> = ({
  onAuthenticated,
  lang,
  onLangChange,
}) => {
  const isElectron = Boolean(window.vanguardDesktop?.isDesktop);
  const isMacDesktop = isElectron && window.vanguardDesktop?.platform === 'darwin';
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const pwChecks = useMemo(() => {
    const minLen = password.length >= 8;
    const mixedCase = /[a-zа-яё]/.test(password) && /[A-ZА-ЯЁ]/.test(password);
    const hasLetter = /[a-zA-Zа-яА-ЯёЁ]/.test(password);
    const hasNumberOrSymbol = /[\d\W_]/.test(password);
    const score =
      (minLen ? 1 : 0) +
      (hasLetter ? 1 : 0) +
      (hasNumberOrSymbol ? 1 : 0) +
      (mixedCase || password.length >= 12 ? 1 : 0);
    return {
      minLen,
      hasLetter,
      hasNumberOrSymbol,
      mixedCase,
      score,
      valid: minLen && hasLetter && hasNumberOrSymbol,
    };
  }, [password]);

  const switchMode = (next: 'login' | 'register') => {
    setMode(next);
    setError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!EMAIL_RE.test(cleanEmail)) {
      setError(
        lang === 'ru'
          ? 'Введите корректный адрес электронной почты (например, name@domain.com).'
          : 'Please enter a valid email address.',
      );
      return;
    }

    if (mode === 'register') {
      if (fullName.trim().length < 2) {
        setError(
          lang === 'ru'
            ? 'Укажите ваше имя или никнейм (минимум 2 символа).'
            : 'Please enter your name or handle (at least 2 characters).',
        );
        return;
      }
      if (!pwChecks.valid) {
        setError(
          lang === 'ru'
            ? 'Пароль должен содержать минимум 8 символов, буквы и хотя бы одну цифру или спецсимвол.'
            : 'Password must be at least 8 characters and include letters and a number or symbol.',
        );
        return;
      }
      if (password !== confirmPassword) {
        setError(lang === 'ru' ? 'Введённые пароли не совпадают.' : 'Passwords do not match.');
        return;
      }
    }

    setLoading(true);
    try {
      const resp =
        mode === 'login'
          ? await api.login(cleanEmail, password)
          : await api.register(cleanEmail, password, fullName.trim());
      setStoredToken(resp.access_token);
      onAuthenticated(resp.user);
    } catch (err) {
      if (err instanceof ApiError) {
        if (err.status === 409) {
          setError(
            lang === 'ru'
              ? 'Аккаунт с таким Email уже зарегистрирован. Переключитесь на вкладку «Вход».'
              : 'An account with this email already exists. Please sign in instead.',
          );
        } else if (err.status === 401) {
          setError(
            lang === 'ru'
              ? 'Неверный Email или пароль. Проверьте введённые данные.'
              : 'Incorrect email or password.',
          );
        } else {
          setError(err.message);
        }
      } else {
        setError(
          lang === 'ru'
            ? 'Не удалось подключиться к локальному сервису Vanguard.'
            : 'Unable to reach Vanguard service.',
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const guideSteps =
    lang === 'ru'
      ? [
          {
            icon: FolderGit2,
            title: 'Аудит локальных папок и GitHub-репозиториев',
            desc: 'Открывайте любой проект на диске или вставляйте ссылку на репозиторий GitHub / GitLab / Bitbucket.',
          },
          {
            icon: FileSearch,
            title: 'Разбор уязвимостей прямо в редакторе кода',
            desc: 'Просматривайте проблемные строки в интерфейсе в стиле VS Code и применяйте исправления в один клик.',
          },
          {
            icon: ShieldCheck,
            title: 'Понятные отчёты и контроль истории',
            desc: 'Наглядные графики рисков, сравнение проверок и готовые отчёты с планом устранения.',
          },
        ]
      : [
          {
            icon: FolderGit2,
            title: 'Audit local folders & GitHub repositories',
            desc: 'Open any project directory on disk or paste a GitHub / GitLab / Bitbucket repository URL.',
          },
          {
            icon: FileSearch,
            title: 'Inspect issues directly inside the code editor',
            desc: 'Review vulnerable lines in a VS Code-style workspace and apply security patches in one click.',
          },
          {
            icon: ShieldCheck,
            title: 'Clear reports & remediation tracking',
            desc: 'Visual risk charts, scan history comparison, and structured reports with prioritized fixes.',
          },
        ];

  const strengthLabel =
    lang === 'ru'
      ? ['', 'Слабый', 'Средний', 'Хороший', 'Надёжный'][pwChecks.score]
      : ['', 'Weak', 'Fair', 'Good', 'Strong'][pwChecks.score];

  return (
    <div className="flex min-h-[100dvh] flex-col bg-[#090A0E] text-[#F4F4F5]">
      {/* Top Window Bar (supports frameless Electron dragging & controls) */}
      <header
        className={`app-drag flex h-11 shrink-0 items-center justify-between border-b border-[#1D212B] bg-[#0C0E13] pr-4 select-none ${
          isMacDesktop ? 'pl-20' : 'pl-4'
        }`}
      >
        <div className="flex items-center gap-2.5">
          <VanguardLogo className="h-5 w-auto" variant="dark" />
        </div>

        <div className="app-no-drag flex items-center gap-2">
          <div className="inline-flex rounded-md border border-[#1E222D] bg-[#12151D] p-0.5 font-mono text-[11px] font-medium">
            <button
              type="button"
              onClick={() => onLangChange('ru')}
              className={`rounded px-2 py-0.5 transition ${
                lang === 'ru' ? 'bg-[#1F2432] text-white' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              RU
            </button>
            <button
              type="button"
              onClick={() => onLangChange('en')}
              className={`rounded px-2 py-0.5 transition ${
                lang === 'en' ? 'bg-[#1F2432] text-white' : 'text-zinc-500 hover:text-zinc-200'
              }`}
            >
              EN
            </button>
          </div>

          <a
            href="https://github.com/phant0mcyber01-hud/Vanguard"
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1.5 rounded-md border border-[#1E222D] bg-[#12151D] px-2.5 py-1 text-xs text-zinc-300 transition hover:border-zinc-600 hover:text-white"
          >
            <Github className="h-3.5 w-3.5" />
            <span>GitHub</span>
          </a>

          {isElectron && !isMacDesktop ? (
            <div className="ml-1 flex items-center border-l border-[#1D212B] pl-1.5">
              <button
                type="button"
                onClick={() => window.vanguardDesktop?.minimize()}
                aria-label="Minimize window"
                className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <Minus className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => window.vanguardDesktop?.toggleMaximize()}
                aria-label="Maximize window"
                className="rounded p-1.5 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
              >
                <Square className="h-3 w-3" />
              </button>
              <button
                type="button"
                onClick={() => window.vanguardDesktop?.close()}
                aria-label="Close window"
                className="rounded p-1.5 text-zinc-400 hover:bg-[#F05032] hover:text-white"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}
        </div>
      </header>

      {/* Main Centered Auth Workspace */}
      <main className="vg-ambient-shell flex flex-1 items-center justify-center px-4 py-8 sm:px-6">
        <div className="grid w-full max-w-5xl grid-cols-1 items-center gap-8 lg:grid-cols-12">
          {/* Left: Clean Brand & Product Purpose (No Tech-Stack Clutter) */}
          <div className="space-y-6 lg:col-span-7">
            <div className="overflow-hidden rounded-xl border border-[#1E222D] bg-[#0D0F15] p-5">
              <AnimatedVanguardBrand mode="obsidian" />
            </div>

            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-zinc-100 sm:text-3xl">
                {lang === 'ru'
                  ? 'Среда аудита безопасности вашего кода'
                  : 'Code & Repository Security Workbench'}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-zinc-400">
                {lang === 'ru'
                  ? 'Находите уязвимости, утечки ключей и опасные зависимости в локальных проектах и репозиториях GitHub с понятным планом исправления.'
                  : 'Find vulnerabilities, secret leaks, and risky dependencies across local folders and GitHub repositories with clear remediation guidance.'}
              </p>
            </div>

            <div className="space-y-3">
              {guideSteps.map((item) => {
                const Icon = item.icon;
                return (
                  <div
                    key={item.title}
                    className="flex items-start gap-3.5 rounded-xl border border-[#1B1F2A] bg-[#101218]/90 p-3.5"
                  >
                    <div className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-[#F05032]/30 bg-[#F05032]/10 text-[#F05032]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <h2 className="text-sm font-medium text-zinc-100">{item.title}</h2>
                      <p className="mt-0.5 text-xs leading-relaxed text-zinc-400">{item.desc}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Right: Clean, Serious Login & Registration Card */}
          <div className="lg:col-span-5">
            <div className="vg-panel rounded-2xl p-6 shadow-2xl">
              {/* Mode Tabs */}
              <div className="grid grid-cols-2 gap-1 rounded-xl border border-[#1E222D] bg-[#0B0D12] p-1">
                <button
                  type="button"
                  onClick={() => switchMode('login')}
                  className={`rounded-lg py-2 text-xs font-semibold transition ${
                    mode === 'login'
                      ? 'bg-[#191D28] text-white shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {lang === 'ru' ? 'Вход' : 'Sign In'}
                </button>
                <button
                  type="button"
                  onClick={() => switchMode('register')}
                  className={`rounded-lg py-2 text-xs font-semibold transition ${
                    mode === 'register'
                      ? 'bg-[#191D28] text-white shadow-sm'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {lang === 'ru' ? 'Регистрация' : 'Create Account'}
                </button>
              </div>

              <div className="mt-5">
                <h2 className="text-base font-semibold text-zinc-100">
                  {mode === 'login'
                    ? lang === 'ru'
                      ? 'Вход в рабочее пространство'
                      : 'Sign in to your workspace'
                    : lang === 'ru'
                      ? 'Создание личного аккаунта'
                      : 'Create your personal account'}
                </h2>
                <p className="mt-1 text-xs text-zinc-400">
                  {mode === 'login'
                    ? lang === 'ru'
                      ? 'Все ваши проекты, история проверок и отчёты изолированы в вашем профиле.'
                      : 'Your projects, scan history, and reports are isolated to your account.'
                    : lang === 'ru'
                      ? 'Укажите реальные данные для сохранения ваших проектов и истории проверок.'
                      : 'Enter your details to persist your audited projects and reports.'}
                </p>
              </div>

              {error ? (
                <div
                  role="alert"
                  className="mt-4 rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-red-300"
                >
                  {error}
                </div>
              ) : null}

              <form onSubmit={handleSubmit} className="mt-4 space-y-3.5" noValidate>
                {mode === 'register' ? (
                  <div>
                    <label
                      htmlFor="auth-fullname"
                      className="mb-1.5 block text-xs font-medium text-zinc-300"
                    >
                      {lang === 'ru' ? 'Имя или никнейм' : 'Name or handle'}
                    </label>
                    <div className="relative">
                      <UserIcon
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-fullname"
                        type="text"
                        required
                        autoComplete="name"
                        value={fullName}
                        onChange={(e) => setFullName(e.target.value)}
                        placeholder={lang === 'ru' ? 'Например, Phant0m' : 'e.g. Alex'}
                        className="w-full bg-[#0B0D12] pl-10 pr-3 py-2.5 text-sm"
                      />
                    </div>
                  </div>
                ) : null}

                <div>
                  <label
                    htmlFor="auth-email"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    Email
                  </label>
                  <div className="relative">
                    <Mail
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-email"
                      type="email"
                      required
                      inputMode="email"
                      autoComplete="username"
                      autoCapitalize="none"
                      autoCorrect="off"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full bg-[#0B0D12] pl-10 pr-3 py-2.5 text-sm"
                    />
                  </div>
                </div>

                <div>
                  <label
                    htmlFor="auth-password"
                    className="mb-1.5 block text-xs font-medium text-zinc-300"
                  >
                    {lang === 'ru' ? 'Пароль' : 'Password'}
                  </label>
                  <div className="relative">
                    <Lock
                      className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                      aria-hidden="true"
                    />
                    <input
                      id="auth-password"
                      type={showPassword ? 'text' : 'password'}
                      required
                      minLength={8}
                      autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={
                        mode === 'register'
                          ? lang === 'ru'
                            ? 'Минимум 8 символов'
                            : 'At least 8 characters'
                          : '••••••••'
                      }
                      className="w-full bg-[#0B0D12] pl-10 pr-11 py-2.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={
                        showPassword
                          ? lang === 'ru'
                            ? 'Скрыть пароль'
                            : 'Hide password'
                          : lang === 'ru'
                            ? 'Показать пароль'
                            : 'Show password'
                      }
                      title={
                        showPassword
                          ? lang === 'ru'
                            ? 'Скрыть пароль'
                            : 'Hide password'
                          : lang === 'ru'
                            ? 'Показать пароль'
                            : 'Show password'
                      }
                      className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-zinc-400 transition hover:bg-[#191D28] hover:text-zinc-100"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>

                  {mode === 'register' ? (
                    <div className="mt-2.5 space-y-2 rounded-lg border border-[#1B1F2A] bg-[#0B0D12] p-2.5">
                      <div className="flex items-center justify-between text-[11px]">
                        <span className="text-zinc-400">
                          {lang === 'ru' ? 'Надёжность пароля' : 'Password strength'}
                        </span>
                        <span
                          className={`font-medium ${
                            pwChecks.score >= 4
                              ? 'text-emerald-400'
                              : pwChecks.score >= 3
                                ? 'text-amber-300'
                                : 'text-zinc-400'
                          }`}
                        >
                          {strengthLabel || '—'}
                        </span>
                      </div>
                      <div className="grid grid-cols-4 gap-1">
                        {[1, 2, 3, 4].map((step) => (
                          <div
                            key={step}
                            className={`h-1 rounded-full transition ${
                              pwChecks.score >= step
                                ? pwChecks.score >= 4
                                  ? 'bg-emerald-400'
                                  : pwChecks.score >= 3
                                    ? 'bg-amber-400'
                                    : 'bg-[#F05032]'
                                : 'bg-[#1D212B]'
                            }`}
                          />
                        ))}
                      </div>
                      <div className="grid grid-cols-1 gap-1 text-[11px]">
                        {[
                          {
                            ok: pwChecks.minLen,
                            label: lang === 'ru' ? 'Не менее 8 символов' : '8+ characters',
                          },
                          {
                            ok: pwChecks.hasLetter,
                            label: lang === 'ru' ? 'Содержит буквы' : 'Contains letters',
                          },
                          {
                            ok: pwChecks.hasNumberOrSymbol,
                            label:
                              lang === 'ru'
                                ? 'Цифра или спецсимвол (!@#$...)'
                                : 'Digit or symbol (!@#$...)',
                          },
                        ].map((rule) => (
                          <div
                            key={rule.label}
                            className={`flex items-center gap-1.5 ${
                              rule.ok ? 'text-emerald-400' : 'text-zinc-500'
                            }`}
                          >
                            <CheckCircle2 className="h-3 w-3 shrink-0" />
                            <span>{rule.label}</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  ) : null}
                </div>

                {mode === 'register' ? (
                  <div>
                    <label
                      htmlFor="auth-confirm-password"
                      className="mb-1.5 block text-xs font-medium text-zinc-300"
                    >
                      {lang === 'ru' ? 'Подтвердите пароль' : 'Confirm password'}
                    </label>
                    <div className="relative">
                      <Lock
                        className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                        aria-hidden="true"
                      />
                      <input
                        id="auth-confirm-password"
                        type={showConfirmPassword ? 'text' : 'password'}
                        required
                        autoComplete="new-password"
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder={lang === 'ru' ? 'Повторите пароль' : 'Repeat password'}
                        className="w-full bg-[#0B0D12] pl-10 pr-11 py-2.5 text-sm"
                      />
                      <button
                        type="button"
                        onClick={() => setShowConfirmPassword((v) => !v)}
                        aria-label={
                          showConfirmPassword
                            ? lang === 'ru'
                              ? 'Скрыть подтверждение пароля'
                              : 'Hide confirm password'
                            : lang === 'ru'
                              ? 'Показать подтверждение пароля'
                              : 'Show confirm password'
                        }
                        className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-md text-zinc-400 transition hover:bg-[#191D28] hover:text-zinc-100"
                      >
                        {showConfirmPassword ? (
                          <EyeOff className="h-4 w-4" />
                        ) : (
                          <Eye className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                  </div>
                ) : null}

                <button
                  type="submit"
                  disabled={loading}
                  className="mt-1 flex w-full items-center justify-center rounded-xl bg-[#F05032] px-4 py-2.5 text-sm font-semibold text-white shadow-sm shadow-[#F05032]/25 transition hover:bg-[#DC4225] disabled:opacity-50"
                >
                  {loading
                    ? lang === 'ru'
                      ? 'Подождите…'
                      : 'Please wait…'
                    : mode === 'login'
                      ? lang === 'ru'
                        ? 'Войти в Vanguard'
                        : 'Sign in to Vanguard'
                      : lang === 'ru'
                        ? 'Зарегистрироваться'
                        : 'Create Account'}
                </button>
              </form>
            </div>
          </div>
        </div>
      </main>
    </div>
  );
};
