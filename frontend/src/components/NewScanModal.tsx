import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  Eye,
  EyeOff,
  Folder,
  FolderOpen,
  GitBranch,
  Globe,
  HardDrive,
  Lock,
  Play,
  Terminal,
} from 'lucide-react';
import { api } from '../api/client';
import type { LocalScanResult, Project } from '../types';
import { Modal } from './Modal';
import type { Lang } from '../i18n/translations';
import { useToast } from './Toast';

interface NewScanModalProps {
  open: boolean;
  onClose: () => void;
  lang: Lang;
  onScanCompleted: (scanId: string, workspaceResult?: LocalScanResult) => void;
}

export const NewScanModal: React.FC<NewScanModalProps> = ({
  open,
  onClose,
  lang,
  onScanCompleted,
}) => {
  const { pushToast } = useToast();
  const [mode, setMode] = useState<'local' | 'git' | 'cli'>('git');
  const [localPath, setLocalPath] = useState('');
  const [repoUrl, setRepoUrl] = useState('');
  const [gitBranch, setGitBranch] = useState('');
  const [gitToken, setGitToken] = useState('');
  const [showToken, setShowToken] = useState(false);
  const [projectName, setProjectName] = useState('');

  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedProjectId, setSelectedProjectId] = useState('');
  const [copied, setCopied] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    setError(null);
    setRunning(false);
    api
      .listProjects()
      .then((list) => {
        setProjects(list);
        if (list.length > 0 && !selectedProjectId) {
          setSelectedProjectId(list[0].id);
        }
      })
      .catch(() => {});
  }, [open]);

  const handleBrowseLocal = async () => {
    if (window.vanguardDesktop?.isDesktop) {
      const picked = await window.vanguardDesktop.pickDirectory();
      if (picked) setLocalPath(picked);
      return;
    }
    try {
      const res = await api.getWorkspacePresets();
      if (!localPath && res.default_root) {
        setLocalPath(res.default_root);
      }
    } catch {
      // Ignore
    }
  };

  const handleRunLocal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!localPath.trim()) {
      setError(
        lang === 'ru' ? 'Укажите путь к локальной папке на диске.' : 'Enter a local directory path.',
      );
      return;
    }
    setError(null);
    setRunning(true);
    try {
      const res = await api.scanLocalDirectory(localPath.trim(), projectName.trim() || undefined);
      pushToast(
        lang === 'ru'
          ? `Проверено файлов: ${res.telemetry.files_scanned} — найдено проблем: ${res.scan.total_findings}`
          : `Scanned ${res.telemetry.files_scanned} files — ${res.scan.total_findings} issues found`,
        'success',
      );
      onClose();
      onScanCompleted(res.scan.id, res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Local folder audit failed');
    } finally {
      setRunning(false);
    }
  };

  const handleRunGit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoUrl.trim()) {
      setError(
        lang === 'ru'
          ? 'Вставьте ссылку на репозиторий (например, https://github.com/owner/repo).'
          : 'Enter a repository URL (e.g. https://github.com/owner/repo).',
      );
      return;
    }
    setError(null);
    setRunning(true);
    try {
      const res = await api.scanGitRepository({
        repo_url: repoUrl.trim(),
        branch: gitBranch.trim() || undefined,
        access_token: gitToken.trim() || undefined,
        project_name: projectName.trim() || undefined,
      });
      setGitToken('');
      pushToast(
        lang === 'ru'
          ? `Репозиторий проверен (${res.telemetry.files_scanned} файлов) — найдено: ${res.scan.total_findings}`
          : `Repository audited (${res.telemetry.files_scanned} files) — ${res.scan.total_findings} issues`,
        'success',
      );
      onClose();
      onScanCompleted(res.scan.id, res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Git repository audit failed');
    } finally {
      setRunning(false);
    }
  };

  const cliSnippet = selectedProjectId
    ? `vanguard scan ./my-project --project-id ${selectedProjectId}`
    : 'vanguard scan ./my-project';

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={lang === 'ru' ? 'Новый аудит безопасности' : 'New Security Audit'}
      subtitle={
        lang === 'ru'
          ? 'Проверьте репозиторий с GitHub / GitLab / Bitbucket или любую локальную папку на диске.'
          : 'Audit a GitHub / GitLab / Bitbucket repository or any local project directory.'
      }
    >
      <div className="space-y-4">
        {/* Mode Switcher */}
        <div className="grid grid-cols-3 gap-1 rounded-xl border border-[#1E222D] bg-[#0B0D12] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('git');
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
              mode === 'git' ? 'bg-[#F05032] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Globe className="h-3.5 w-3.5" />
            <span>GitHub / Git</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('local');
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
              mode === 'local' ? 'bg-[#F05032] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <HardDrive className="h-3.5 w-3.5" />
            <span>{lang === 'ru' ? 'Папка на диске' : 'Local Folder'}</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('cli');
              setError(null);
            }}
            className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-medium transition ${
              mode === 'cli' ? 'bg-[#F05032] text-white' : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            <Terminal className="h-3.5 w-3.5" />
            <span>CLI</span>
          </button>
        </div>

        {error ? (
          <div className="rounded-lg border border-red-500/35 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
            {error}
          </div>
        ) : null}

        {mode === 'git' ? (
          <form onSubmit={handleRunGit} className="space-y-3.5">
            <div>
              <label htmlFor="git-url" className="mb-1.5 block text-xs font-medium text-zinc-300">
                {lang === 'ru'
                  ? 'Ссылка на репозиторий (GitHub, GitLab, Bitbucket, Codeberg)'
                  : 'Repository URL (GitHub, GitLab, Bitbucket, Codeberg)'}
              </label>
              <div className="relative">
                <Globe
                  className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#F05032]"
                  aria-hidden="true"
                />
                <input
                  id="git-url"
                  type="url"
                  required
                  value={repoUrl}
                  onChange={(e) => setRepoUrl(e.target.value)}
                  placeholder="https://github.com/owner/repository"
                  className="w-full bg-[#0B0D12] pl-10 pr-3 py-2 font-mono text-xs text-zinc-100"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label htmlFor="git-branch" className="mb-1.5 block text-xs font-medium text-zinc-300">
                  {lang === 'ru' ? 'Ветка или тег (необязательно)' : 'Branch or tag (optional)'}
                </label>
                <div className="relative">
                  <GitBranch
                    className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
                    aria-hidden="true"
                  />
                  <input
                    id="git-branch"
                    type="text"
                    value={gitBranch}
                    onChange={(e) => setGitBranch(e.target.value)}
                    placeholder="main"
                    className="w-full bg-[#0B0D12] pl-9 pr-3 py-2 font-mono text-xs"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="git-proj-name" className="mb-1.5 block text-xs font-medium text-zinc-300">
                  {lang === 'ru' ? 'Название в списке (необязательно)' : 'Display name (optional)'}
                </label>
                <input
                  id="git-proj-name"
                  type="text"
                  value={projectName}
                  onChange={(e) => setProjectName(e.target.value)}
                  placeholder={lang === 'ru' ? 'По умолчанию из URL' : 'Defaults to repo name'}
                  className="w-full bg-[#0B0D12] px-3 py-2 text-xs"
                />
              </div>
            </div>

            <div>
              <label htmlFor="git-pat" className="mb-1.5 block text-xs font-medium text-zinc-300">
                {lang === 'ru'
                  ? 'Токен доступа для приватного репозитория (не сохраняется)'
                  : 'Access token for private repo (never stored)'}
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
                  aria-hidden="true"
                />
                <input
                  id="git-pat"
                  type={showToken ? 'text' : 'password'}
                  value={gitToken}
                  onChange={(e) => setGitToken(e.target.value)}
                  placeholder={
                    lang === 'ru'
                      ? 'Оставьте пустым для публичных репозиториев'
                      : 'Leave empty for public repositories'
                  }
                  className="w-full bg-[#0B0D12] pl-10 pr-11 py-2 font-mono text-xs"
                />
                <button
                  type="button"
                  onClick={() => setShowToken((v) => !v)}
                  aria-label={lang === 'ru' ? 'Показать токен' : 'Toggle token visibility'}
                  className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded text-zinc-400 hover:text-zinc-100"
                >
                  {showToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#1E222D] px-3.5 py-2 text-xs text-zinc-300 hover:bg-[#161922]"
              >
                {lang === 'ru' ? 'Отмена' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={running}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#DC4225] disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                <span>
                  {running
                    ? lang === 'ru'
                      ? 'Клонирование и аудит…'
                      : 'Cloning & auditing…'
                    : lang === 'ru'
                      ? 'Проверить репозиторий'
                      : 'Audit Repository'}
                </span>
              </button>
            </div>
          </form>
        ) : mode === 'local' ? (
          <form onSubmit={handleRunLocal} className="space-y-3.5">
            <div>
              <label htmlFor="local-folder-path" className="mb-1.5 block text-xs font-medium text-zinc-300">
                {lang === 'ru' ? 'Путь к папке проекта на компьютере' : 'Local project folder path'}
              </label>
              <div className="flex gap-2">
                <div className="relative flex-1">
                  <FolderOpen
                    className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#F05032]"
                    aria-hidden="true"
                  />
                  <input
                    id="local-folder-path"
                    type="text"
                    required
                    value={localPath}
                    onChange={(e) => setLocalPath(e.target.value)}
                    placeholder="C:\Projects\my-service"
                    className="w-full bg-[#0B0D12] pl-10 pr-3 py-2 font-mono text-xs"
                  />
                </div>
                {window.vanguardDesktop?.isDesktop ? (
                  <button
                    type="button"
                    onClick={handleBrowseLocal}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#242936] bg-[#141720] px-3 py-2 text-xs font-medium text-zinc-200 hover:bg-[#191D28]"
                  >
                    <Folder className="h-3.5 w-3.5 text-zinc-400" />
                    <span>{lang === 'ru' ? 'Обзор…' : 'Browse…'}</span>
                  </button>
                ) : null}
              </div>
            </div>

            <div>
              <label htmlFor="local-proj-name" className="mb-1.5 block text-xs font-medium text-zinc-300">
                {lang === 'ru' ? 'Название проекта (необязательно)' : 'Project label (optional)'}
              </label>
              <input
                id="local-proj-name"
                type="text"
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder={lang === 'ru' ? 'По умолчанию имя папки' : 'Defaults to folder name'}
                className="w-full bg-[#0B0D12] px-3 py-2 text-xs"
              />
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-[#1E222D] px-3.5 py-2 text-xs text-zinc-300 hover:bg-[#161922]"
              >
                {lang === 'ru' ? 'Отмена' : 'Cancel'}
              </button>
              <button
                type="submit"
                disabled={running}
                className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#DC4225] disabled:opacity-50"
              >
                <Play className="h-3.5 w-3.5" />
                <span>
                  {running
                    ? lang === 'ru'
                      ? 'Сканирование…'
                      : 'Scanning…'
                    : lang === 'ru'
                      ? 'Запустить аудит папки'
                      : 'Scan Folder'}
                </span>
              </button>
            </div>
          </form>
        ) : (
          <div className="space-y-3">
            {projects.length > 0 ? (
              <div>
                <label htmlFor="cli-proj" className="mb-1.5 block text-xs font-medium text-zinc-300">
                  {lang === 'ru' ? 'Целевой проект' : 'Target project'}
                </label>
                <select
                  id="cli-proj"
                  value={selectedProjectId}
                  onChange={(e) => setSelectedProjectId(e.target.value)}
                  className="w-full bg-[#0B0D12] font-mono text-xs"
                >
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} ({p.repository_name})
                    </option>
                  ))}
                </select>
              </div>
            ) : null}

            <div className="rounded-lg border border-[#1E222D] bg-[#0B0D12] p-3">
              <div className="flex items-center justify-between gap-2">
                <code className="overflow-x-auto font-mono text-xs text-zinc-200">{cliSnippet}</code>
                <button
                  type="button"
                  onClick={() => {
                    navigator.clipboard.writeText(cliSnippet);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                  aria-label="Copy CLI command"
                  className="shrink-0 rounded p-1.5 text-zinc-400 hover:bg-[#191D28] hover:text-zinc-100"
                >
                  {copied ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
