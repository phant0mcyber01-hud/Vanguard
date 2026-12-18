import React, { useEffect, useState } from 'react';
import {
  ArrowDownToLine,
  Check,
  Copy,
  Eye,
  EyeOff,
  KeyRound,
  Lock,
  Plus,
  RefreshCw,
  Terminal,
  Trash2,
} from 'lucide-react';
import { api, ApiError } from '../api/client';
import type { CliToken, DesktopUpdateState, User } from '../types';
import type { Lang } from '../i18n/translations';
import { useToast } from '../components/Toast';

interface SettingsPageProps {
  user: User;
  lang?: Lang;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ user, lang = 'ru' }) => {
  const { pushToast } = useToast();
  const [tokens, setTokens] = useState<CliToken[]>([]);
  const [tokenName, setTokenName] = useState('');
  const [expiresDays, setExpiresDays] = useState(30);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [creating, setCreating] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [updatingPw, setUpdatingPw] = useState(false);

  const isDesktop = Boolean(window.vanguardDesktop?.isDesktop);
  const [updateState, setUpdateState] = useState<DesktopUpdateState | null>(null);

  const load = async () => {
    const list = await api.listCliTokens();
    setTokens(list);
  };

  useEffect(() => {
    load();
    if (!isDesktop) return;
    window.vanguardDesktop?.getUpdateState?.().then((s) => {
      if (s) setUpdateState(s);
    });
    return window.vanguardDesktop?.onUpdateStatus?.((next) => setUpdateState(next));
  }, [isDesktop]);

  const handleCheckUpdates = async () => {
    if (!window.vanguardDesktop?.checkForUpdates) {
      pushToast(
        lang === 'ru'
          ? 'У вас открыта старая оболочка Desktop без модуля обновлений — установите свежий Setup.exe один раз.'
          : 'This older desktop shell does not include the updater bridge — install the latest Setup.exe once.',
        'error',
      );
      return;
    }
    try {
      const res = await window.vanguardDesktop.checkForUpdates();
      if (res) {
        setUpdateState(res);
        if (res.status === 'up-to-date') {
          pushToast(
            lang === 'ru'
              ? `Установлена последняя версия (v${res.currentVersion})`
              : `You are on the latest version (v${res.currentVersion})`,
            'success',
          );
        } else if (res.status === 'available') {
          pushToast(
            lang === 'ru'
              ? `Найдено обновление v${res.latestVersion}`
              : `Update v${res.latestVersion} is available`,
            'info',
          );
        } else if (res.status === 'error') {
          pushToast(res.error || 'Update check failed', 'error');
        }
      }
    } catch (err) {
      pushToast(
        err instanceof Error ? err.message : 'Unable to check for updates',
        'error',
      );
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tokenName.trim()) return;
    setCreating(true);
    try {
      const created = await api.createCliToken(
        tokenName.trim(),
        ['projects:read', 'projects:write', 'scans:read', 'scans:write', 'reports:read'],
        expiresDays,
      );
      setCreatedToken(created.token || null);
      setTokenName('');
      await load();
    } finally {
      setCreating(false);
    }
  };

  const handleRevoke = async (id: string) => {
    await api.revokeCliToken(id);
    await load();
  };

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      pushToast(
        lang === 'ru'
          ? 'Новый пароль должен содержать не менее 8 символов.'
          : 'New password must be at least 8 characters.',
        'error',
      );
      return;
    }
    setUpdatingPw(true);
    try {
      await api.changePassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      pushToast(
        lang === 'ru' ? 'Пароль успешно обновлён.' : 'Password updated successfully.',
        'success',
      );
    } catch (err) {
      pushToast(
        err instanceof ApiError ? err.message : 'Failed to update password',
        'error',
      );
    } finally {
      setUpdatingPw(false);
    }
  };

  return (
    <div className="vg-page-enter space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight text-zinc-100">
          {lang === 'ru' ? 'Настройки профиля и доступа' : 'Account & Access Settings'}
        </h1>
        <p className="mt-0.5 text-xs text-zinc-400">
          {lang === 'ru'
            ? 'Управление учётной записью, смена пароля и выпуск токенов для консольного клиента.'
            : 'Manage your profile, update your password, and issue scoped CLI tokens.'}
        </p>
      </div>

      {/* Account Card */}
      <div className="vg-panel rounded-xl p-5">
        <h2 className="text-sm font-semibold text-zinc-100">
          {lang === 'ru' ? 'Профиль пользователя' : 'Account Profile'}
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs text-zinc-500">Email</p>
            <p className="mt-1 font-mono text-xs text-zinc-200">{user.email}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">{lang === 'ru' ? 'Имя / Никнейм' : 'Display name'}</p>
            <p className="mt-1 text-xs font-medium text-zinc-200">{user.full_name || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">{lang === 'ru' ? 'ID профиля' : 'User ID'}</p>
            <p className="mt-1 font-mono text-xs text-zinc-400">{user.id}</p>
          </div>
        </div>
      </div>

      {/* Desktop Application Updates Card */}
      <div className="vg-panel rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              {lang === 'ru' ? 'Обновления приложения' : 'Application Updates'}
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              {lang === 'ru'
                ? 'Vanguard Studio проверяет новые релизы на GitHub и устанавливает обновление только по вашему нажатию.'
                : 'Vanguard Studio checks GitHub Releases automatically and only installs updates when you click Update.'}
            </p>
          </div>

          {isDesktop ? (
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={updateState?.status === 'checking' || updateState?.status === 'downloading'}
                onClick={handleCheckUpdates}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#242936] bg-[#131620] px-3 py-1.5 text-xs font-medium text-zinc-200 transition hover:border-zinc-500 disabled:opacity-50"
              >
                <RefreshCw
                  className={`h-3.5 w-3.5 ${updateState?.status === 'checking' ? 'animate-spin' : ''}`}
                />
                <span>
                  {updateState?.status === 'checking'
                    ? lang === 'ru'
                      ? 'Проверка…'
                      : 'Checking…'
                    : lang === 'ru'
                      ? 'Проверить обновления'
                      : 'Check for updates'}
                </span>
              </button>

              {updateState &&
              (updateState.status === 'available' || updateState.status === 'downloaded') ? (
                <button
                  type="button"
                  onClick={() => window.vanguardDesktop?.installUpdate?.()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#DC4225]"
                >
                  <ArrowDownToLine className="h-3.5 w-3.5" />
                  <span>
                    {lang === 'ru'
                      ? `Обновить до v${updateState.latestVersion}`
                      : `Update to v${updateState.latestVersion}`}
                  </span>
                </button>
              ) : null}
            </div>
          ) : (
            <a
              href="https://github.com/phant0mcyber01-hud/Vanguard/releases"
              target="_blank"
              rel="noreferrer"
              className="rounded-lg border border-[#242936] bg-[#131620] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-zinc-500"
            >
              {lang === 'ru' ? 'Открыть GitHub Releases' : 'View GitHub Releases'}
            </a>
          )}
        </div>

        {isDesktop ? (
          <div className="mt-3.5 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#1D212B] bg-[#0B0D12] px-3.5 py-2.5 text-xs">
            <div className="flex items-center gap-3 font-mono">
              <span className="text-zinc-400">
                {lang === 'ru' ? 'Текущая версия:' : 'Installed:'}{' '}
                <strong className="text-zinc-100">v{updateState?.currentVersion || '2.0.0'}</strong>
              </span>
              {updateState?.status === 'up-to-date' ? (
                <span className="rounded bg-emerald-500/15 px-2 py-0.5 font-sans text-[11px] text-emerald-400">
                  {lang === 'ru' ? 'Актуальная версия' : 'Up to date'}
                </span>
              ) : updateState?.status === 'available' ? (
                <span className="rounded bg-[#F05032]/15 px-2 py-0.5 font-sans text-[11px] font-medium text-[#FF8A73]">
                  {lang === 'ru'
                    ? `Доступна v${updateState.latestVersion}`
                    : `v${updateState.latestVersion} available`}
                </span>
              ) : updateState?.status === 'downloading' ? (
                <span className="font-mono text-[#FF8A73] tabular-nums">
                  {lang === 'ru' ? 'Загрузка:' : 'Downloading:'} {updateState.progress}%
                </span>
              ) : updateState?.status === 'installing' ? (
                <span className="font-sans text-[#FF8A73]">
                  {lang === 'ru' ? 'Тихая установка и перезапуск…' : 'Silent install & restart…'}
                </span>
              ) : updateState?.status === 'error' ? (
                <span className="font-sans text-red-400">{updateState.error}</span>
              ) : null}
            </div>

            {updateState?.checkedAt ? (
              <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                {lang === 'ru' ? 'Проверено:' : 'Checked:'}{' '}
                {new Date(updateState.checkedAt).toLocaleTimeString()}
              </span>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Password Update */}
      <div className="vg-panel rounded-xl p-5">
        <div className="flex items-center gap-2">
          <Lock className="h-4 w-4 text-[#F05032]" />
          <h2 className="text-sm font-semibold text-zinc-100">
            {lang === 'ru' ? 'Смена пароля' : 'Change Password'}
          </h2>
        </div>
        <form onSubmit={handlePasswordChange} className="mt-3.5 grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-5">
            <label htmlFor="cur-pw" className="mb-1.5 block text-xs text-zinc-400">
              {lang === 'ru' ? 'Текущий пароль' : 'Current password'}
            </label>
            <div className="relative">
              <input
                id="cur-pw"
                type={showCurrentPw ? 'text' : 'password'}
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full bg-[#0B0D12] pr-11 text-xs"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPw((v) => !v)}
                aria-label={lang === 'ru' ? 'Показать текущий пароль' : 'Toggle current password'}
                className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-zinc-400 hover:text-zinc-100"
              >
                {showCurrentPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div className="sm:col-span-5">
            <label htmlFor="new-pw" className="mb-1.5 block text-xs text-zinc-400">
              {lang === 'ru' ? 'Новый пароль (8+ символов, буква и цифра)' : 'New password (8+ chars)'}
            </label>
            <div className="relative">
              <input
                id="new-pw"
                type={showNewPw ? 'text' : 'password'}
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full bg-[#0B0D12] pr-11 text-xs"
              />
              <button
                type="button"
                onClick={() => setShowNewPw((v) => !v)}
                aria-label={lang === 'ru' ? 'Показать новый пароль' : 'Toggle new password'}
                className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-zinc-400 hover:text-zinc-100"
              >
                {showNewPw ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>
          </div>

          <div className="flex items-end sm:col-span-2">
            <button
              type="submit"
              disabled={updatingPw}
              className="w-full rounded-lg bg-[#F05032] px-3.5 py-2 text-xs font-semibold text-white transition hover:bg-[#DC4225] disabled:opacity-50"
            >
              {updatingPw ? '…' : lang === 'ru' ? 'Обновить' : 'Update'}
            </button>
          </div>
        </form>
      </div>

      {/* Scoped CLI Tokens */}
      <div className="vg-panel rounded-xl p-5">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#F05032]" />
          <h2 className="text-sm font-semibold text-zinc-100">
            {lang === 'ru' ? 'Токены для консольного клиента (CLI)' : 'Scoped CLI Tokens'}
          </h2>
        </div>
        <p className="mt-1 text-xs text-zinc-400">
          {lang === 'ru'
            ? 'Используются для отправки результатов сканирования из терминала и CI/CD без передачи основного пароля.'
            : 'Used to submit scan results from terminal or CI pipelines without exposing your password.'}
        </p>

        {createdToken ? (
          <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4">
            <p className="text-xs font-medium text-emerald-300">
              {lang === 'ru'
                ? 'Скопируйте токен сейчас — повторно он показан не будет:'
                : 'Copy your new CLI token now — it will not be shown again:'}
            </p>
            <div className="mt-2 flex items-center justify-between gap-2 rounded border border-emerald-500/30 bg-[#0A0B0E] px-3 py-2">
              <code className="truncate font-mono text-xs text-emerald-200">{createdToken}</code>
              <button
                type="button"
                onClick={() => {
                  navigator.clipboard.writeText(createdToken);
                  setCopied(true);
                  setTimeout(() => setCopied(false), 1800);
                }}
                aria-label="Copy CLI token"
                className="shrink-0 rounded p-1 text-emerald-300 hover:bg-emerald-500/20"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
              </button>
            </div>
          </div>
        ) : null}

        <form onSubmit={handleCreate} className="mt-4 flex flex-wrap items-end gap-3">
          <div className="min-w-[220px] flex-1">
            <label htmlFor="cli-token-name" className="mb-1.5 block text-xs text-zinc-400">
              {lang === 'ru' ? 'Название токена' : 'Token label'}
            </label>
            <input
              id="cli-token-name"
              type="text"
              required
              value={tokenName}
              onChange={(e) => setTokenName(e.target.value)}
              placeholder={lang === 'ru' ? 'Рабочий ноутбук / GitHub Actions' : 'Workstation CLI'}
              className="w-full bg-[#0B0D12] text-xs"
            />
          </div>
          <div className="w-36">
            <label htmlFor="cli-token-days" className="mb-1.5 block text-xs text-zinc-400">
              {lang === 'ru' ? 'Срок (дней)' : 'Expires (days)'}
            </label>
            <input
              id="cli-token-days"
              type="number"
              min={1}
              max={365}
              value={expiresDays}
              onChange={(e) => setExpiresDays(Number(e.target.value))}
              className="w-full bg-[#0B0D12] text-xs tabular-nums"
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-4 py-2 text-xs font-semibold text-white hover:bg-[#DC4225] disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>
              {creating
                ? '…'
                : lang === 'ru'
                  ? 'Выпустить токен'
                  : 'Generate token'}
            </span>
          </button>
        </form>

        <div className="mt-5 divide-y divide-[#1D212B] rounded-lg border border-[#1D212B] bg-[#0B0D12]">
          {tokens.length === 0 ? (
            <p className="p-4 text-xs text-zinc-500">
              {lang === 'ru' ? 'Активных CLI-токенов пока нет.' : 'No CLI tokens issued yet.'}
            </p>
          ) : (
            tokens.map((t) => (
              <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-zinc-200">{t.name}</span>
                    <code className="rounded bg-[#141720] px-1.5 py-0.5 font-mono text-[11px] text-zinc-400">
                      {t.token_prefix}...
                    </code>
                    {t.revoked_at ? (
                      <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] text-red-400">
                        {lang === 'ru' ? 'Отозван' : 'Revoked'}
                      </span>
                    ) : (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-400">
                        {lang === 'ru' ? 'Активен' : 'Active'}
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-zinc-500">
                    {t.scopes.join(', ')} &middot; {new Date(t.expires_at).toLocaleDateString()}
                  </p>
                </div>
                {!t.revoked_at ? (
                  <button
                    type="button"
                    onClick={() => handleRevoke(t.id)}
                    className="inline-flex items-center gap-1 rounded border border-red-500/30 px-2.5 py-1 text-red-400 hover:bg-red-500/10"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>{lang === 'ru' ? 'Отозвать' : 'Revoke'}</span>
                  </button>
                ) : null}
              </div>
            ))
          )}
        </div>
      </div>

      {/* CLI Reference */}
      <div className="vg-panel rounded-xl p-5">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-[#F05032]" />
          <h2 className="text-sm font-semibold text-zinc-100">
            {lang === 'ru' ? 'Подключение из терминала' : 'Terminal CLI Quickstart'}
          </h2>
        </div>
        <pre className="mt-3 overflow-x-auto rounded-lg border border-[#1D212B] bg-[#0B0D12] p-4 font-mono text-xs leading-relaxed text-zinc-300">
{`vanguard login --url http://127.0.0.1:8000 --email ${user.email}
vanguard scan ./my-project
vanguard report <scan_id> --format sarif --output vanguard.sarif.json`}
        </pre>
      </div>
    </div>
  );
};
