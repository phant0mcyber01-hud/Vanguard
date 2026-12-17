import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Check,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  Folder,
  FolderOpen,
  GitBranch,
  Globe,
  HardDrive,
  Lock,
  Play,
  ShieldCheck,
  Sparkles,
  Wrench,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  LocalScanResult,
  WorkspaceEntry,
  WorkspaceFilePreview,
  WorkspacePreset,
} from '../types';
import type { Lang } from '../i18n/translations';
import { SeverityBadge } from '../components/SeverityBadge';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';

interface WorkspaceStudioPageProps {
  lang: Lang;
  onOpenScanDetail: (scanId: string) => void;
  initialScanResult?: LocalScanResult | null;
}

export const WorkspaceStudioPage: React.FC<WorkspaceStudioPageProps> = ({
  lang,
  onOpenScanDetail,
  initialScanResult,
}) => {
  const { pushToast } = useToast();
  const [sourceType, setSourceType] = useState<'local' | 'git'>('local');
  const [presets, setPresets] = useState<WorkspacePreset[]>([]);
  const [targetPath, setTargetPath] = useState('');

  // Git repository inputs
  const [repoUrl, setRepoUrl] = useState('');
  const [gitBranch, setGitBranch] = useState('');
  const [gitToken, setGitToken] = useState('');
  const [showGitToken, setShowGitToken] = useState(false);

  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<LocalScanResult | null>(initialScanResult || null);

  const [dirEntries, setDirEntries] = useState<WorkspaceEntry[]>([]);
  const [explorerMode, setExplorerMode] = useState<'risk' | 'files'>('risk');
  const [explorerPath, setExplorerPath] = useState('');
  const [explorerParent, setExplorerParent] = useState<string | null>(null);
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [filePreview, setFilePreview] = useState<WorkspaceFilePreview | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [copiedFixLine, setCopiedFixLine] = useState<number | null>(null);
  const [patchingLine, setPatchingLine] = useState<number | null>(null);
  const [problemsExpanded, setProblemsExpanded] = useState(true);

  // Fallback Directory Picker Modal
  const [browserOpen, setBrowserOpen] = useState(false);
  const [browserPath, setBrowserPath] = useState('');
  const [browserParent, setBrowserParent] = useState<string | null>(null);
  const [browserItems, setBrowserItems] = useState<WorkspaceEntry[]>([]);

  const loadFile = async (rootPath: string, relFile: string) => {
    setLoadingFile(true);
    try {
      const preview = await api.readWorkspaceFile(rootPath, relFile);
      setSelectedFile(preview.file_path);
      setOpenTabs((prev) =>
        prev.includes(preview.file_path) ? prev : [...prev.slice(-7), preview.file_path],
      );
      setFilePreview(preview);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to read file', 'error');
    } finally {
      setLoadingFile(false);
    }
  };

  const hydrateScanWorkspace = async (res: LocalScanResult) => {
    setScanResult(res);
    setTargetPath(res.workspace_path);
    const listing = await api.browseWorkspace(res.workspace_path);
    setExplorerPath(listing.current_path);
    setExplorerParent(listing.parent_path);
    setDirEntries(listing.entries);
    setOpenTabs([]);

    const firstRisky = res.telemetry.file_risk_map[0]?.file_path;
    const firstRegularFile = listing.entries.find((e) => !e.is_dir)?.name;
    const fileToOpen = firstRisky || firstRegularFile || null;
    if (fileToOpen) {
      await loadFile(res.workspace_path, fileToOpen);
    } else {
      setFilePreview(null);
    }
  };

  useEffect(() => {
    if (initialScanResult) {
      hydrateScanWorkspace(initialScanResult).catch(() => {});
    }
  }, [initialScanResult]);

  useEffect(() => {
    api
      .getWorkspacePresets()
      .then((res) => {
        setPresets(res.presets);
        if (!initialScanResult && !targetPath && res.presets.length > 0) {
          setTargetPath(res.presets[0].path);
        }
      })
      .catch(() => {});
  }, []);

  const closeTab = (relFile: string) => {
    const nextTabs = openTabs.filter((t) => t !== relFile);
    setOpenTabs(nextTabs);
    if (selectedFile === relFile) {
      const fallback = nextTabs[nextTabs.length - 1] || null;
      setSelectedFile(fallback);
      if (fallback && scanResult) {
        loadFile(scanResult.workspace_path, fallback);
      } else {
        setFilePreview(null);
      }
    }
  };

  const browseSubfolder = async (nextDir: string) => {
    try {
      const listing = await api.browseWorkspace(nextDir);
      setExplorerPath(listing.current_path);
      setExplorerParent(listing.parent_path);
      setDirEntries(listing.entries);
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to list folder', 'error');
    }
  };

  const runAuditOnFolder = async (folderPath: string) => {
    if (!folderPath.trim()) return;
    setScanning(true);
    try {
      const res = await api.scanLocalDirectory(folderPath.trim());
      await hydrateScanWorkspace(res);
      pushToast(
        lang === 'ru'
          ? `Проверено ${res.telemetry.files_scanned} файлов — обнаружено проблем: ${res.scan.total_findings}`
          : `Audited ${res.telemetry.files_scanned} files — ${res.scan.total_findings} issues found`,
        'success',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Folder audit failed', 'error');
    } finally {
      setScanning(false);
    }
  };

  const runAuditOnGitRepo = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!repoUrl.trim()) return;
    setScanning(true);
    try {
      const res = await api.scanGitRepository({
        repo_url: repoUrl.trim(),
        branch: gitBranch.trim() || undefined,
        access_token: gitToken.trim() || undefined,
      });
      setGitToken('');
      await hydrateScanWorkspace(res);
      pushToast(
        lang === 'ru'
          ? `Репозиторий клонирован и проверен (${res.telemetry.files_scanned} файлов) — проблем: ${res.scan.total_findings}`
          : `Repository cloned & audited (${res.telemetry.files_scanned} files) — ${res.scan.total_findings} issues`,
        'success',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Git repository audit failed', 'error');
    } finally {
      setScanning(false);
    }
  };

  const handleApplyPatchToDisk = async (lineNumber: number, replacement: string) => {
    if (!scanResult || !filePreview) return;
    setPatchingLine(lineNumber);
    try {
      const updated = await api.applyWorkspacePatch(
        scanResult.workspace_path,
        filePreview.file_path,
        lineNumber,
        replacement,
      );
      setFilePreview(updated);
      const refreshed = await api.scanLocalDirectory(scanResult.workspace_path);
      setScanResult(refreshed);
      pushToast(
        lang === 'ru'
          ? `Исправление записано в ${updated.file_path}:${lineNumber} — оценка ${refreshed.telemetry.grade}`
          : `Patched ${updated.file_path}:${lineNumber} — Grade ${refreshed.telemetry.grade}`,
        'success',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to patch file', 'error');
    } finally {
      setPatchingLine(null);
    }
  };

  const handlePickFolder = async () => {
    if (window.vanguardDesktop?.isDesktop) {
      const picked = await window.vanguardDesktop.pickDirectory();
      if (picked) {
        setTargetPath(picked);
        runAuditOnFolder(picked);
      }
      return;
    }
    const browseRes = await api.browseWorkspace(targetPath || undefined);
    setBrowserPath(browseRes.current_path);
    setBrowserParent(browseRes.parent_path);
    setBrowserItems(browseRes.entries.filter((e) => e.is_dir));
    setBrowserOpen(true);
  };

  const navigateBrowser = async (nextPath: string) => {
    const browseRes = await api.browseWorkspace(nextPath);
    setBrowserPath(browseRes.current_path);
    setBrowserParent(browseRes.parent_path);
    setBrowserItems(browseRes.entries.filter((e) => e.is_dir));
  };

  const gradeColor = (grade?: string) => {
    if (!grade) return 'text-zinc-200 border-zinc-700 bg-zinc-800/50';
    if (grade.startsWith('A')) return 'text-emerald-400 border-emerald-500/35 bg-emerald-500/10';
    if (grade === 'B') return 'text-sky-400 border-sky-500/35 bg-sky-500/10';
    if (grade === 'C') return 'text-amber-300 border-amber-500/35 bg-amber-500/10';
    return 'text-[#FF7A61] border-[#F05032]/40 bg-[#F05032]/12';
  };

  const findingsByLine = useMemo(() => {
    const map = new Map<number, WorkspaceFilePreview['findings']>();
    if (filePreview) {
      for (const f of filePreview.findings) {
        const ln = f.line_start || 1;
        const cur = map.get(ln) || [];
        cur.push(f);
        map.set(ln, cur);
      }
    }
    return map;
  }, [filePreview]);

  const workspaceLabel = useMemo(() => {
    if (!scanResult) return '';
    if (scanResult.repo_url) return scanResult.repo_url.replace(/^https?:\/\//, '');
    const parts = scanResult.workspace_path.split(/[/\\]/).filter(Boolean);
    return parts[parts.length - 1] || scanResult.workspace_path;
  }, [scanResult]);

  return (
    <div className="vg-page-enter space-y-3.5">
      {/* VS Code Workspace Target Bar: Local Disk OR GitHub/Git URL */}
      <div className="vg-panel rounded-xl p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="inline-flex rounded-lg border border-[#1E222D] bg-[#0B0D12] p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setSourceType('local')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition ${
                sourceType === 'local'
                  ? 'bg-[#F05032] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <HardDrive className="h-3.5 w-3.5" />
              <span>{lang === 'ru' ? 'Локальная папка' : 'Local Folder'}</span>
            </button>
            <button
              type="button"
              onClick={() => setSourceType('git')}
              className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 font-medium transition ${
                sourceType === 'git'
                  ? 'bg-[#F05032] text-white'
                  : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Globe className="h-3.5 w-3.5" />
              <span>{lang === 'ru' ? 'GitHub / Git-репозиторий' : 'GitHub / Git Repository'}</span>
            </button>
          </div>

          {/* Real Recent / Detected Repositories */}
          {presets.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] text-zinc-500">
                {lang === 'ru' ? 'Быстрый выбор:' : 'Recent:'}
              </span>
              {presets.slice(0, 4).map((pr) => (
                <button
                  key={pr.path}
                  type="button"
                  onClick={() => {
                    setSourceType('local');
                    setTargetPath(pr.path);
                    runAuditOnFolder(pr.path);
                  }}
                  className={`rounded-md border px-2 py-0.5 font-mono text-[11px] transition ${
                    targetPath === pr.path
                      ? 'border-[#F05032]/60 bg-[#F05032]/15 text-white'
                      : 'border-[#1E222D] bg-[#0B0D12] text-zinc-400 hover:border-zinc-600 hover:text-zinc-200'
                  }`}
                >
                  {pr.label}
                </button>
              ))}
            </div>
          ) : null}
        </div>

        {sourceType === 'local' ? (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <div className="relative min-w-[240px] flex-1">
              <FolderOpen
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#F05032]"
                aria-hidden="true"
              />
              <input
                type="text"
                value={targetPath}
                onChange={(e) => setTargetPath(e.target.value)}
                spellCheck={false}
                aria-label="Local workspace folder path"
                placeholder={
                  lang === 'ru'
                    ? 'Выберите или введите путь к папке с кодом (например, C:\\Projects\\my-app)…'
                    : 'Enter or browse to a local project directory…'
                }
                className="w-full bg-[#090A0E] pl-10 pr-3 py-2 font-mono text-xs text-zinc-200"
              />
            </div>

            <button
              type="button"
              onClick={handlePickFolder}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#242936] bg-[#141720] px-3 py-2 text-xs font-medium text-zinc-200 transition hover:border-zinc-600 hover:bg-[#191D28]"
            >
              <Folder className="h-3.5 w-3.5 text-zinc-400" />
              <span>{lang === 'ru' ? 'Обзор папок…' : 'Browse…'}</span>
            </button>

            <button
              type="button"
              disabled={scanning || !targetPath.trim()}
              onClick={() => runAuditOnFolder(targetPath)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#DC4225] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              <span>
                {scanning
                  ? lang === 'ru'
                    ? 'Проверка…'
                    : 'Auditing…'
                  : lang === 'ru'
                    ? 'Проверить папку'
                    : 'Audit Folder'}
              </span>
            </button>
          </div>
        ) : (
          <form onSubmit={runAuditOnGitRepo} className="mt-3 flex flex-wrap items-center gap-2">
            <div className="relative min-w-[240px] flex-1">
              <Globe
                className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#F05032]"
                aria-hidden="true"
              />
              <input
                type="text"
                required
                value={repoUrl}
                onChange={(e) => setRepoUrl(e.target.value)}
                spellCheck={false}
                aria-label="Git repository URL"
                placeholder="https://github.com/owner/repository"
                className="w-full bg-[#090A0E] pl-10 pr-3 py-2 font-mono text-xs text-zinc-200"
              />
            </div>

            <div className="relative w-32">
              <GitBranch
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
                aria-hidden="true"
              />
              <input
                type="text"
                value={gitBranch}
                onChange={(e) => setGitBranch(e.target.value)}
                placeholder={lang === 'ru' ? 'Ветка' : 'Branch'}
                aria-label="Branch"
                className="w-full bg-[#090A0E] pl-8 pr-2.5 py-2 font-mono text-xs"
              />
            </div>

            <div className="relative w-52">
              <Lock
                className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500"
                aria-hidden="true"
              />
              <input
                type={showGitToken ? 'text' : 'password'}
                value={gitToken}
                onChange={(e) => setGitToken(e.target.value)}
                placeholder={lang === 'ru' ? 'Токен (если приватный)' : 'Token (if private)'}
                aria-label="Private repository token"
                className="w-full bg-[#090A0E] pl-8 pr-9 py-2 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => setShowGitToken((v) => !v)}
                aria-label="Toggle token visibility"
                className="absolute right-1.5 top-1/2 flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded text-zinc-400 hover:text-zinc-100"
              >
                {showGitToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
              </button>
            </div>

            <button
              type="submit"
              disabled={scanning || !repoUrl.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-4 py-2 text-xs font-semibold text-white transition hover:bg-[#DC4225] disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              <span>
                {scanning
                  ? lang === 'ru'
                    ? 'Клонирование…'
                    : 'Cloning…'
                  : lang === 'ru'
                    ? 'Проверить репозиторий'
                    : 'Audit Repo'}
              </span>
            </button>
          </form>
        )}

        {/* Audit Summary Strip */}
        {scanResult ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#1D212B] pt-2.5 text-xs">
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 font-semibold ${gradeColor(
                  scanResult.telemetry.grade,
                )}`}
              >
                {lang === 'ru' ? 'Оценка' : 'Grade'} {scanResult.telemetry.grade} &middot;{' '}
                {scanResult.telemetry.security_score}/100
              </span>
              <span className="text-zinc-400">
                <strong className="text-zinc-200">{scanResult.telemetry.files_scanned}</strong>{' '}
                {lang === 'ru' ? 'файлов' : 'files'}
              </span>
              <span className="text-zinc-400">
                <strong className="text-zinc-200">{scanResult.telemetry.lines_scanned}</strong>{' '}
                {lang === 'ru' ? 'строк кода' : 'lines'}
              </span>
              <span className="text-zinc-400">
                <strong className="text-zinc-200">{scanResult.scan.total_findings}</strong>{' '}
                {lang === 'ru' ? 'проблем' : 'issues'}
              </span>
              <span className="text-emerald-400">{scanResult.telemetry.duration_ms} ms</span>
            </div>

            <button
              type="button"
              onClick={() => onOpenScanDetail(scanResult.scan.id)}
              className="text-xs font-medium text-[#FF8A73] hover:underline"
            >
              {lang === 'ru' ? 'Открыть полный отчёт проверки →' : 'Open full scan report →'}
            </button>
          </div>
        ) : null}
      </div>

      {/* VS Code Workbench Split: Explorer Sidebar + Code Editor + Collapsible Bottom Problems Panel */}
      {!scanResult ? (
        <div className="vg-panel flex flex-col items-center justify-center rounded-xl px-6 py-16 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-xl border border-[#F05032]/30 bg-[#F05032]/10 text-[#F05032]">
            <FolderOpen className="h-6 w-6" />
          </div>
          <h2 className="mt-4 text-base font-semibold text-zinc-100">
            {lang === 'ru'
              ? 'Откройте папку проекта или репозиторий GitHub для начала аудита'
              : 'Open a local folder or GitHub repository to begin auditing'}
          </h2>
          <p className="mt-1.5 max-w-lg text-xs leading-relaxed text-zinc-400">
            {lang === 'ru'
              ? 'Выберите папку на вашем компьютере кнопкой «Обзор папок…» или переключитесь на вкладку «GitHub / Git-репозиторий» и вставьте ссылку на репозиторий.'
              : 'Choose any folder on disk via "Browse…" or switch to "GitHub / Git Repository" and paste a repository URL.'}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-3.5 lg:grid-cols-12">
          {/* Left VS Code Explorer Pane */}
          <div className="vg-panel flex max-h-[680px] flex-col overflow-hidden rounded-xl lg:col-span-3">
            <div className="flex items-center justify-between gap-2 border-b border-[#1D212B] bg-[#0C0E13] px-2.5 py-2">
              <div className="inline-flex rounded-md border border-[#1E222D] bg-[#08090C] p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setExplorerMode('risk')}
                  className={`rounded px-2 py-0.5 font-medium transition ${
                    explorerMode === 'risk'
                      ? 'bg-[#F05032] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {lang === 'ru' ? 'Риски' : 'Risks'} ({scanResult.telemetry.file_risk_map.length})
                </button>
                <button
                  type="button"
                  onClick={() => setExplorerMode('files')}
                  className={`rounded px-2 py-0.5 font-medium transition ${
                    explorerMode === 'files'
                      ? 'bg-[#F05032] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {lang === 'ru' ? 'Файлы' : 'Files'}
                </button>
              </div>

              {window.vanguardDesktop?.revealInExplorer ? (
                <button
                  type="button"
                  onClick={() => window.vanguardDesktop?.revealInExplorer?.(scanResult.workspace_path)}
                  title={lang === 'ru' ? 'Открыть в Проводнике Windows' : 'Reveal in Explorer'}
                  className="inline-flex items-center gap-1 rounded border border-[#242936] bg-[#12151D] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300 hover:text-white"
                >
                  <ExternalLink className="h-3 w-3" />
                </button>
              ) : null}
            </div>

            <div className="flex-1 divide-y divide-[#151821] overflow-y-auto">
              {explorerMode === 'files' ? (
                <>
                  {explorerParent && explorerPath !== scanResult.workspace_path ? (
                    <button
                      type="button"
                      onClick={() => browseSubfolder(explorerParent)}
                      className="flex w-full items-center gap-2 bg-[#0B0D12] px-3 py-2 text-left font-mono text-xs text-zinc-400 hover:bg-[#141720] hover:text-zinc-200"
                    >
                      <ArrowUp className="h-3.5 w-3.5 text-[#F05032]" />
                      <span>..</span>
                    </button>
                  ) : null}
                  {dirEntries.map((entry) =>
                    entry.is_dir ? (
                      <button
                        key={entry.path}
                        type="button"
                        onClick={() => browseSubfolder(entry.path)}
                        className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-zinc-300 hover:bg-[#13161F]"
                      >
                        <span className="flex min-w-0 items-center gap-2 font-mono text-xs">
                          <ChevronRight className="h-3 w-3 shrink-0 text-zinc-500" />
                          <Folder className="h-3.5 w-3.5 shrink-0 text-[#F05032]" />
                          <span className="truncate">{entry.name}</span>
                        </span>
                      </button>
                    ) : (
                      <button
                        key={entry.path}
                        type="button"
                        onClick={() => loadFile(scanResult.workspace_path, entry.path)}
                        className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition ${
                          selectedFile === entry.name
                            ? 'bg-[#181C26] text-white'
                            : 'text-zinc-400 hover:bg-[#13161F] hover:text-zinc-200'
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2 font-mono text-xs">
                          <FileCode2 className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                          <span className="truncate">{entry.name}</span>
                        </span>
                        <span className="font-mono text-[10px] text-zinc-600 tabular-nums">
                          {entry.size > 1024 ? `${(entry.size / 1024).toFixed(1)}K` : `${entry.size}B`}
                        </span>
                      </button>
                    ),
                  )}
                </>
              ) : (
                <>
                  {scanResult.telemetry.file_risk_map.map((risk) => {
                    const active = selectedFile === risk.file_path;
                    return (
                      <button
                        key={risk.file_path}
                        type="button"
                        onClick={() => loadFile(scanResult.workspace_path, risk.file_path)}
                        className={`relative flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left transition ${
                          active ? 'bg-[#181C26] text-white' : 'text-zinc-300 hover:bg-[#13161F]'
                        }`}
                      >
                        {active ? (
                          <span className="absolute left-0 top-1 bottom-1 w-[2.5px] bg-[#F05032]" />
                        ) : null}
                        <div className="flex min-w-0 items-center gap-2">
                          <FileCode2
                            className={`h-3.5 w-3.5 shrink-0 ${
                              risk.critical > 0
                                ? 'text-red-400'
                                : risk.high > 0
                                  ? 'text-orange-400'
                                  : 'text-amber-300'
                            }`}
                          />
                          <span className="truncate font-mono text-xs">{risk.file_path}</span>
                        </div>
                        <div className="flex shrink-0 items-center gap-1 font-mono text-[10px] tabular-nums">
                          {risk.critical > 0 ? (
                            <span className="rounded bg-red-500/20 px-1.5 py-0.5 text-red-400">
                              {risk.critical}C
                            </span>
                          ) : null}
                          {risk.high > 0 ? (
                            <span className="rounded bg-orange-500/20 px-1.5 py-0.5 text-orange-400">
                              {risk.high}H
                            </span>
                          ) : null}
                          {risk.medium + risk.low > 0 ? (
                            <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-zinc-300">
                              {risk.medium + risk.low}M
                            </span>
                          ) : null}
                        </div>
                      </button>
                    );
                  })}

                  {dirEntries
                    .filter(
                      (e) =>
                        !e.is_dir &&
                        !scanResult.telemetry.file_risk_map.some((r) => r.file_path === e.name),
                    )
                    .slice(0, 15)
                    .map((entry) => (
                      <button
                        key={entry.path}
                        type="button"
                        onClick={() => loadFile(scanResult.workspace_path, entry.path)}
                        className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left transition ${
                          selectedFile === entry.name
                            ? 'bg-[#181C26] text-white'
                            : 'text-zinc-500 hover:bg-[#13161F] hover:text-zinc-300'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500/70" />
                          <span className="truncate font-mono text-xs">{entry.name}</span>
                        </div>
                        <span className="font-mono text-[10px] text-emerald-500/70">OK</span>
                      </button>
                    ))}
                </>
              )}
            </div>
          </div>

          {/* Right VS Code Editor + Bottom Problems Panel */}
          <div className="vg-panel flex max-h-[680px] flex-col overflow-hidden rounded-xl lg:col-span-9">
            {/* VS Code Open File Tabs */}
            {openTabs.length > 0 ? (
              <div className="flex items-center gap-0.5 overflow-x-auto border-b border-[#1D212B] bg-[#090B0F] px-1.5 pt-1">
                {openTabs.map((tab) => {
                  const isActive = selectedFile === tab;
                  const tabName = tab.split('/').pop() || tab;
                  return (
                    <div
                      key={tab}
                      className={`flex shrink-0 items-center gap-1.5 rounded-t border-t-2 px-2.5 py-1.5 font-mono text-[11px] transition ${
                        isActive
                          ? 'border-[#F05032] bg-[#0C0E13] text-white'
                          : 'border-transparent text-zinc-500 hover:bg-[#11141C] hover:text-zinc-300'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => loadFile(scanResult.workspace_path, tab)}
                        className="max-w-[160px] truncate"
                        title={tab}
                      >
                        {tabName}
                      </button>
                      <button
                        type="button"
                        onClick={() => closeTab(tab)}
                        aria-label={`Close ${tabName}`}
                        className="rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-100"
                      >
                        <X className="h-2.5 w-2.5" />
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : null}

            {/* VS Code Breadcrumbs Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1D212B] bg-[#0C0E13] px-3.5 py-1.5 text-xs">
              <div className="flex items-center gap-1.5 font-mono text-[11px] text-zinc-400">
                <span className="text-zinc-500">{workspaceLabel}</span>
                {filePreview?.file_path.split('/').map((part, i, arr) => (
                  <React.Fragment key={`${part}-${i}`}>
                    <ChevronRight className="h-3 w-3 text-zinc-600" />
                    <span className={i === arr.length - 1 ? 'font-medium text-zinc-100' : ''}>
                      {part}
                    </span>
                  </React.Fragment>
                ))}
              </div>
              {filePreview ? (
                <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                  {filePreview.total_lines} {lang === 'ru' ? 'стр.' : 'lines'} &middot;{' '}
                  <span className={filePreview.findings.length > 0 ? 'text-[#FF8A73]' : 'text-emerald-400'}>
                    {filePreview.findings.length}{' '}
                    {lang === 'ru' ? 'уязвимостей в файле' : 'issues in file'}
                  </span>
                </span>
              ) : null}
            </div>

            {/* Code Lines Area */}
            <div className="min-h-0 flex-1 overflow-auto bg-[#090A0E] font-mono text-xs">
              {loadingFile ? (
                <div className="p-8 text-center text-zinc-500">
                  {lang === 'ru' ? 'Чтение файла…' : 'Loading file…'}
                </div>
              ) : !filePreview ? (
                <div className="p-12 text-center font-sans text-xs text-zinc-500">
                  {lang === 'ru'
                    ? 'Выберите файл в проводнике слева, чтобы просмотреть код и рекомендации.'
                    : 'Select a file in the explorer to inspect source code and security recommendations.'}
                </div>
              ) : (
                <div className="divide-y divide-[#11131A]">
                  {filePreview.lines.map((lineText, idx) => {
                    const lineNo = idx + 1;
                    const lineFindings = findingsByLine.get(lineNo);
                    const hasIssue = Boolean(lineFindings && lineFindings.length > 0);

                    return (
                      <React.Fragment key={lineNo}>
                        <div
                          className={`flex items-start ${
                            hasIssue
                              ? 'border-l-2 border-[#F05032] bg-[#F05032]/10'
                              : 'hover:bg-[#0D1017]'
                          }`}
                        >
                          <span className="w-12 shrink-0 select-none py-1 pr-3 text-right text-[11px] text-zinc-600 tabular-nums">
                            {lineNo}
                          </span>
                          <pre className="flex-1 overflow-x-auto py-1 pr-4 whitespace-pre text-zinc-200">
                            {lineText || ' '}
                          </pre>
                        </div>

                        {lineFindings?.map((f) => (
                          <div
                            key={f.fingerprint}
                            className="border-y border-[#F05032]/30 bg-[#121016] px-4 py-3 text-xs"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div className="flex flex-wrap items-center gap-2">
                                <AlertTriangle className="h-3.5 w-3.5 text-[#F05032]" />
                                <SeverityBadge severity={f.severity} />
                                <span className="rounded bg-[#090A0E] px-1.5 py-0.5 font-mono text-[11px] text-[#FF8A73]">
                                  {f.cwe}
                                </span>
                                {f.owasp ? (
                                  <span className="rounded border border-[#242936] bg-[#0B0D12] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                                    {f.owasp}
                                  </span>
                                ) : null}
                                <span className="font-sans font-semibold text-zinc-100">
                                  {f.title}
                                </span>
                              </div>
                              <span className="font-mono text-[11px] text-zinc-500">{f.rule_id}</span>
                            </div>

                            <p className="mt-1.5 font-sans text-xs leading-relaxed text-zinc-300">
                              {f.description}
                            </p>

                            {f.attack_scenario ? (
                              <div className="mt-2 rounded-lg border border-amber-500/25 bg-amber-500/5 px-2.5 py-2 font-sans text-[11.5px] leading-relaxed text-amber-200/90">
                                <strong className="font-semibold text-amber-300">
                                  {lang === 'ru' ? 'Сценарий атаки: ' : 'Exploit scenario: '}
                                </strong>
                                {f.attack_scenario}
                              </div>
                            ) : null}

                            <div className="mt-2 rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-2.5">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span className="inline-flex items-center gap-1 font-sans text-[11px] font-medium text-emerald-400">
                                  <Sparkles className="h-3 w-3 shrink-0" />
                                  <span>{f.recommendation}</span>
                                </span>
                                {f.suggested_fix ? (
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      disabled={
                                        patchingLine === lineNo ||
                                        f.suggested_fix.includes('[REDACTED')
                                      }
                                      onClick={() =>
                                        handleApplyPatchToDisk(lineNo, f.suggested_fix || '')
                                      }
                                      className="inline-flex shrink-0 items-center gap-1 rounded bg-[#F05032] px-2.5 py-1 font-sans text-[11px] font-semibold text-white transition hover:bg-[#DC4225] disabled:opacity-50"
                                    >
                                      <Wrench className="h-3 w-3" />
                                      <span>
                                        {patchingLine === lineNo
                                          ? '…'
                                          : lang === 'ru'
                                            ? 'Применить в файл'
                                            : 'Apply fix'}
                                      </span>
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        navigator.clipboard.writeText(f.suggested_fix || '');
                                        setCopiedFixLine(lineNo);
                                        pushToast(
                                          lang === 'ru' ? 'Патч скопирован' : 'Patch copied',
                                          'info',
                                        );
                                        setTimeout(() => setCopiedFixLine(null), 1500);
                                      }}
                                      className="inline-flex shrink-0 items-center gap-1 rounded border border-emerald-500/30 bg-[#090A0E] px-2 py-1 font-sans text-[11px] text-emerald-300 hover:bg-emerald-500/15"
                                    >
                                      {copiedFixLine === lineNo ? (
                                        <Check className="h-3 w-3" />
                                      ) : (
                                        <Copy className="h-3 w-3" />
                                      )}
                                      <span>{lang === 'ru' ? 'Копировать' : 'Copy'}</span>
                                    </button>
                                  </div>
                                ) : null}
                              </div>
                              {f.suggested_fix ? (
                                <pre className="mt-1.5 overflow-x-auto rounded bg-[#090A0E] px-2.5 py-1.5 font-mono text-[11px] text-emerald-300">
                                  + {f.suggested_fix}
                                </pre>
                              ) : null}
                            </div>
                          </div>
                        ))}
                      </React.Fragment>
                    );
                  })}
                </div>
              )}
            </div>

            {/* VS Code Bottom Problems Panel */}
            <div className="border-t border-[#1D212B] bg-[#0B0D12]">
              <button
                type="button"
                onClick={() => setProblemsExpanded((v) => !v)}
                className="flex w-full items-center justify-between px-3.5 py-1.5 text-left text-[11px] font-semibold uppercase tracking-wider text-zinc-300 hover:bg-[#11141C]"
              >
                <span className="flex items-center gap-2">
                  <span>{lang === 'ru' ? 'Проблемы в проекте' : 'Workspace Problems'}</span>
                  <span className="rounded-full bg-[#F05032]/20 px-2 py-0.2 font-mono text-[10px] text-[#FF8A73] tabular-nums">
                    {scanResult.findings_preview.length}
                  </span>
                </span>
                {problemsExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5 text-zinc-500" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5 text-zinc-500" />
                )}
              </button>

              {problemsExpanded ? (
                <div className="max-h-36 divide-y divide-[#151821] overflow-y-auto border-t border-[#151821]">
                  {scanResult.findings_preview.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-emerald-400">
                      {lang === 'ru'
                        ? 'Уязвимостей в проверенных файлах не обнаружено.'
                        : 'No vulnerabilities detected across scanned files.'}
                    </p>
                  ) : (
                    scanResult.findings_preview.slice(0, 40).map((f) => (
                      <button
                        key={`${f.fingerprint}-${f.file_path}-${f.line_start}`}
                        type="button"
                        onClick={() => loadFile(scanResult.workspace_path, f.file_path)}
                        className="flex w-full items-center justify-between gap-3 px-3.5 py-1.5 text-left text-xs hover:bg-[#131722]"
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <SeverityBadge severity={f.severity} />
                          <span className="truncate text-zinc-200">{f.title}</span>
                        </div>
                        <span className="shrink-0 font-mono text-[11px] text-zinc-500 tabular-nums">
                          {f.file_path}:{f.line_start}
                        </span>
                      </button>
                    ))
                  )}
                </div>
              ) : null}
            </div>
          </div>
        </div>
      )}

      {/* Fallback Disk Directory Browser Modal */}
      <Modal
        open={browserOpen}
        onClose={() => setBrowserOpen(false)}
        title={lang === 'ru' ? 'Выбор локальной папки на диске' : 'Select Local Directory'}
        subtitle={browserPath}
      >
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            {browserParent ? (
              <button
                type="button"
                onClick={() => navigateBrowser(browserParent)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-[#242936] bg-[#0A0B0E] px-3 py-1.5 text-xs text-zinc-300 hover:bg-[#161921]"
              >
                <ArrowUp className="h-3.5 w-3.5" />
                <span>{lang === 'ru' ? 'Выше' : 'Up'}</span>
              </button>
            ) : (
              <span />
            )}

            <button
              type="button"
              onClick={() => {
                setTargetPath(browserPath);
                setBrowserOpen(false);
                runAuditOnFolder(browserPath);
              }}
              className="rounded-lg bg-[#F05032] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#DC4225]"
            >
              {lang === 'ru' ? 'Проверить эту папку' : 'Audit this folder'}
            </button>
          </div>

          <div className="max-h-64 divide-y divide-[#1D212B] overflow-y-auto rounded-lg border border-[#1D212B] bg-[#090A0E]">
            {browserItems.length === 0 ? (
              <p className="p-4 text-center text-xs text-zinc-500">
                {lang === 'ru' ? 'Вложенных папок нет' : 'No subdirectories'}
              </p>
            ) : (
              browserItems.map((dir) => (
                <button
                  key={dir.path}
                  type="button"
                  onClick={() => navigateBrowser(dir.path)}
                  className="flex w-full items-center justify-between px-3.5 py-2.5 text-left text-xs text-zinc-200 hover:bg-[#141720]"
                >
                  <span className="flex items-center gap-2 font-mono">
                    <Folder className="h-3.5 w-3.5 text-[#F05032]" />
                    {dir.name}
                  </span>
                  {dir.is_git_repo ? (
                    <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[10px] text-emerald-400">
                      git
                    </span>
                  ) : null}
                </button>
              ))
            )}
          </div>
        </div>
      </Modal>
    </div>
  );
};
