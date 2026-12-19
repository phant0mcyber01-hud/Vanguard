import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from 'react';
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
  FilePlus2,
  Folder,
  FolderOpen,
  FolderPlus,
  GitBranch,
  Globe,
  HardDrive,
  Lock,
  Pencil,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  LocalScanResult,
  RichInlineFinding,
  WorkspaceEntry,
  WorkspaceFilePreview,
  WorkspacePreset,
  WorkspaceSearchMatch,
} from '../types';
import type { Lang } from '../i18n/translations';
import { SeverityBadge } from '../components/SeverityBadge';
import { Modal } from '../components/Modal';
import { useToast } from '../components/Toast';

// Lazy-load Monaco Editor so initial app startup remains instant
const VanguardCodeEditor = lazy(() =>
  import('../components/VanguardCodeEditor').then((m) => ({ default: m.VanguardCodeEditor })),
);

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
  const [explorerMode, setExplorerMode] = useState<'risk' | 'files' | 'search'>('risk');
  const [explorerPath, setExplorerPath] = useState('');
  const [explorerParent, setExplorerParent] = useState<string | null>(null);
  const [openTabs, setOpenTabs] = useState<string[]>([]);
  const [selectedFile, setSelectedFile] = useState<string | null>(null);
  const [filePreview, setFilePreview] = useState<WorkspaceFilePreview | null>(null);
  const [loadingFile, setLoadingFile] = useState(false);
  const [copiedFixLine, setCopiedFixLine] = useState<number | null>(null);
  const [patchingLine, setPatchingLine] = useState<number | null>(null);
  const [problemsExpanded, setProblemsExpanded] = useState(true);
  const [problemsTab, setProblemsTab] = useState<'file' | 'project'>('file');

  // Real IDE editor buffer & dirty state per file
  const [draftsByFile, setDraftsByFile] = useState<Record<string, string>>({});
  const [savedByFile, setSavedByFile] = useState<Record<string, string>>({});
  const [liveFindings, setLiveFindings] = useState<RichInlineFinding[]>([]);
  const [auditingLive, setAuditingLive] = useState(false);
  const [savingFile, setSavingFile] = useState(false);
  const [cursorPos, setCursorPos] = useState<{ line: number; column: number }>({ line: 1, column: 1 });
  const [focusTarget, setFocusTarget] = useState<{ line: number; token: number } | null>(null);
  const auditTimerRef = useRef<number | null>(null);

  // Project-wide search state
  const [searchQuery, setSearchQuery] = useState('');
  const [searchCaseSensitive, setSearchCaseSensitive] = useState(false);
  const [searching, setSearching] = useState(false);
  const [searchResults, setSearchResults] = useState<WorkspaceSearchMatch[] | null>(null);
  const [searchMeta, setSearchMeta] = useState<{ files: number; truncated: boolean } | null>(null);

  // Fallback Directory Picker Modal
  const [browserOpen, setBrowserOpen] = useState(false);
  const [browserPath, setBrowserPath] = useState('');
  const [browserParent, setBrowserParent] = useState<string | null>(null);
  const [browserItems, setBrowserItems] = useState<WorkspaceEntry[]>([]);

  const isFileDirty = (relFile: string) =>
    Object.prototype.hasOwnProperty.call(draftsByFile, relFile) &&
    draftsByFile[relFile] !== savedByFile[relFile];

  const activeContent =
    selectedFile && Object.prototype.hasOwnProperty.call(draftsByFile, selectedFile)
      ? draftsByFile[selectedFile]
      : (filePreview?.content ?? filePreview?.lines.join('\n') ?? '');

  const loadFile = async (rootPath: string, relFile: string, jumpLine?: number) => {
    setLoadingFile(true);
    try {
      const preview = await api.readWorkspaceFile(rootPath, relFile, true);
      const textContent = preview.content ?? preview.lines.join('\n');
      setSelectedFile(preview.file_path);
      setOpenTabs((prev) =>
        prev.includes(preview.file_path) ? prev : [...prev.slice(-11), preview.file_path],
      );
      setSavedByFile((prev) => ({ ...prev, [preview.file_path]: textContent }));
      setDraftsByFile((prev) =>
        Object.prototype.hasOwnProperty.call(prev, preview.file_path)
          ? prev
          : { ...prev, [preview.file_path]: textContent },
      );
      setFilePreview(preview);
      setLiveFindings(preview.findings);
      if (jumpLine && jumpLine > 0) {
        setFocusTarget({ line: jumpLine, token: Date.now() });
      }
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Unable to read file', 'error');
    } finally {
      setLoadingFile(false);
    }
  };

  const handleEditorChange = (nextValue: string) => {
    if (!selectedFile) return;
    const currentPath = selectedFile;
    setDraftsByFile((prev) => ({ ...prev, [currentPath]: nextValue }));

    // Debounced live AST/SAST/Secrets audit as you type (380ms)
    if (auditTimerRef.current) window.clearTimeout(auditTimerRef.current);
    setAuditingLive(true);
    auditTimerRef.current = window.setTimeout(async () => {
      try {
        const res = await api.instantAudit(currentPath, nextValue);
        setLiveFindings(res.findings);
      } catch {
        // Keep last valid findings on transient error
      } finally {
        setAuditingLive(false);
      }
    }, 380);
  };

  const handleSaveCurrentFile = async () => {
    if (!scanResult || !selectedFile) return;
    setSavingFile(true);
    try {
      const res = await api.saveWorkspaceFile(scanResult.workspace_path, selectedFile, activeContent);
      const nextText = res.content ?? activeContent;
      setSavedByFile((prev) => ({ ...prev, [res.file_path]: nextText }));
      setDraftsByFile((prev) => ({ ...prev, [res.file_path]: nextText }));
      setFilePreview(res);
      setLiveFindings(res.findings);
      pushToast(
        lang === 'ru'
          ? `Сохранено: ${res.file_path} · проблем: ${res.findings.length}`
          : `Saved ${res.file_path} · ${res.findings.length} issues`,
        'success',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to save file', 'error');
    } finally {
      setSavingFile(false);
    }
  };

  const handleRevertCurrentFile = () => {
    if (!selectedFile) return;
    const original = savedByFile[selectedFile];
    if (original === undefined) return;
    setDraftsByFile((prev) => ({ ...prev, [selectedFile]: original }));
    if (filePreview) setLiveFindings(filePreview.findings);
    pushToast(
      lang === 'ru' ? 'Изменения отменены — загружена версия с диска' : 'Reverted to disk version',
      'info',
    );
  };

  const hydrateScanWorkspace = async (res: LocalScanResult) => {
    setScanResult(res);
    setTargetPath(res.workspace_path);
    const listing = await api.browseWorkspace(res.workspace_path);
    setExplorerPath(listing.current_path);
    setExplorerParent(listing.parent_path);
    setDirEntries(listing.entries);
    setOpenTabs([]);
    setDraftsByFile({});
    setSavedByFile({});
    setSearchResults(null);
    setSearchMeta(null);

    const firstRisky = res.telemetry.file_risk_map[0]?.file_path;
    const firstRegularFile = listing.entries.find((e) => !e.is_dir)?.name;
    const fileToOpen = firstRisky || firstRegularFile || null;
    if (fileToOpen) {
      await loadFile(res.workspace_path, fileToOpen);
    } else {
      setFilePreview(null);
      setLiveFindings([]);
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
    if (isFileDirty(relFile)) {
      const okClose = window.confirm(
        lang === 'ru'
          ? `В файле ${relFile} есть несохранённые изменения. Закрыть без сохранения?`
          : `File ${relFile} has unsaved changes. Close without saving?`,
      );
      if (!okClose) return;
    }
    const nextTabs = openTabs.filter((t) => t !== relFile);
    setOpenTabs(nextTabs);
    setDraftsByFile((prev) => {
      const copy = { ...prev };
      delete copy[relFile];
      return copy;
    });
    if (selectedFile === relFile) {
      const fallback = nextTabs[nextTabs.length - 1] || null;
      setSelectedFile(fallback);
      if (fallback && scanResult) {
        loadFile(scanResult.workspace_path, fallback);
      } else {
        setFilePreview(null);
        setLiveFindings([]);
      }
    }
  };

  const getRelativeExplorerDir = (): string => {
    if (!scanResult || !explorerPath) return '';
    const rootNorm = scanResult.workspace_path.replace(/\\/g, '/').replace(/\/+$/, '');
    const curNorm = explorerPath.replace(/\\/g, '/').replace(/\/+$/, '');
    if (curNorm === rootNorm) return '';
    if (curNorm.startsWith(`${rootNorm}/`)) return curNorm.slice(rootNorm.length + 1);
    return '';
  };

  const handleCreateEntry = async (isDir: boolean) => {
    if (!scanResult) return;
    const promptMsg = isDir
      ? lang === 'ru'
        ? 'Имя новой папки:'
        : 'New folder name:'
      : lang === 'ru'
        ? 'Имя нового файла (например, app.py):'
        : 'New file name (e.g. app.py):';
    const rawName = window.prompt(promptMsg);
    if (!rawName || !rawName.trim()) return;
    const prefix = getRelativeExplorerDir();
    const relPath = prefix ? `${prefix}/${rawName.trim()}` : rawName.trim();
    try {
      const created = await api.createWorkspaceEntry(scanResult.workspace_path, relPath, isDir);
      await browseSubfolder(explorerPath || scanResult.workspace_path);
      if (!isDir) {
        await loadFile(scanResult.workspace_path, created.relative_path);
      }
      pushToast(
        lang === 'ru'
          ? `${isDir ? 'Папка создана' : 'Файл создан'}: ${created.relative_path}`
          : `${isDir ? 'Folder created' : 'File created'}: ${created.relative_path}`,
        'success',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to create entry', 'error');
    }
  };

  const handleRenameEntry = async (entry: WorkspaceEntry, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!scanResult) return;
    const nextName = window.prompt(
      lang === 'ru' ? `Новое имя для ${entry.name}:` : `Rename ${entry.name} to:`,
      entry.name,
    );
    if (!nextName || !nextName.trim() || nextName.trim() === entry.name) return;
    const prefix = getRelativeExplorerDir();
    const oldRel = prefix ? `${prefix}/${entry.name}` : entry.name;
    const newRel = prefix ? `${prefix}/${nextName.trim()}` : nextName.trim();
    try {
      const res = await api.renameWorkspaceEntry(scanResult.workspace_path, oldRel, newRel);
      await browseSubfolder(explorerPath || scanResult.workspace_path);
      setOpenTabs((prev) => prev.map((t) => (t === res.old_path ? res.new_path : t)));
      if (selectedFile === res.old_path) {
        await loadFile(scanResult.workspace_path, res.new_path);
      }
      pushToast(
        lang === 'ru' ? `Переименовано в ${res.name}` : `Renamed to ${res.name}`,
        'success',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Rename failed', 'error');
    }
  };

  const handleDeleteEntry = async (entry: WorkspaceEntry, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!scanResult) return;
    const confirmed = window.confirm(
      lang === 'ru'
        ? `Удалить ${entry.is_dir ? 'папку' : 'файл'} «${entry.name}» с диска?`
        : `Delete ${entry.is_dir ? 'folder' : 'file'} "${entry.name}" from disk?`,
    );
    if (!confirmed) return;
    const prefix = getRelativeExplorerDir();
    const relPath = prefix ? `${prefix}/${entry.name}` : entry.name;
    try {
      await api.deleteWorkspaceEntry(scanResult.workspace_path, relPath);
      await browseSubfolder(explorerPath || scanResult.workspace_path);
      if (openTabs.includes(relPath)) {
        const nextTabs = openTabs.filter((t) => t !== relPath);
        setOpenTabs(nextTabs);
        if (selectedFile === relPath) {
          const fallback = nextTabs[nextTabs.length - 1] || null;
          setSelectedFile(fallback);
          if (fallback) {
            await loadFile(scanResult.workspace_path, fallback);
          } else {
            setFilePreview(null);
            setLiveFindings([]);
          }
        }
      }
      pushToast(lang === 'ru' ? `Удалено: ${entry.name}` : `Deleted ${entry.name}`, 'success');
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Delete failed', 'error');
    }
  };

  const handleSearchProject = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (!scanResult || !searchQuery.trim()) return;
    setSearching(true);
    try {
      const res = await api.searchWorkspace(
        scanResult.workspace_path,
        searchQuery.trim(),
        searchCaseSensitive,
      );
      setSearchResults(res.matches);
      setSearchMeta({ files: res.files_searched, truncated: res.truncated });
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Search failed', 'error');
    } finally {
      setSearching(false);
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
      await api.applyWorkspacePatch(
        scanResult.workspace_path,
        filePreview.file_path,
        lineNumber,
        replacement,
      );
      const reloaded = await api.readWorkspaceFile(
        scanResult.workspace_path,
        filePreview.file_path,
        true,
      );
      const nextText = reloaded.content ?? reloaded.lines.join('\n');
      setSavedByFile((prev) => ({ ...prev, [reloaded.file_path]: nextText }));
      setDraftsByFile((prev) => ({ ...prev, [reloaded.file_path]: nextText }));
      setFilePreview(reloaded);
      setLiveFindings(reloaded.findings);
      const refreshed = await api.scanLocalDirectory(scanResult.workspace_path);
      setScanResult(refreshed);
      pushToast(
        lang === 'ru'
          ? `Исправление записано в ${reloaded.file_path}:${lineNumber} — оценка ${refreshed.telemetry.grade}`
          : `Patched ${reloaded.file_path}:${lineNumber} — Grade ${refreshed.telemetry.grade}`,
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
          {/* Left VS Code Explorer Pane: Risks | Files (CRUD) | Project Search */}
          <div className="vg-panel flex h-[700px] flex-col overflow-hidden rounded-xl lg:col-span-3">
            <div className="flex items-center justify-between gap-1.5 border-b border-[#1D212B] bg-[#0C0E13] px-2 py-2">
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
                <button
                  type="button"
                  onClick={() => setExplorerMode('search')}
                  title={lang === 'ru' ? 'Поиск по проекту' : 'Search across project'}
                  className={`inline-flex items-center rounded px-1.5 py-0.5 font-medium transition ${
                    explorerMode === 'search'
                      ? 'bg-[#F05032] text-white'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  <Search className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex items-center gap-1">
                {explorerMode === 'files' ? (
                  <>
                    <button
                      type="button"
                      onClick={() => void handleCreateEntry(false)}
                      title={lang === 'ru' ? 'Новый файл' : 'New file'}
                      className="rounded border border-[#242936] bg-[#12151D] p-1 text-zinc-300 hover:text-white"
                    >
                      <FilePlus2 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void handleCreateEntry(true)}
                      title={lang === 'ru' ? 'Новая папка' : 'New folder'}
                      className="rounded border border-[#242936] bg-[#12151D] p-1 text-zinc-300 hover:text-white"
                    >
                      <FolderPlus className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => void browseSubfolder(explorerPath || scanResult.workspace_path)}
                      title={lang === 'ru' ? 'Обновить список файлов' : 'Refresh files'}
                      className="rounded border border-[#242936] bg-[#12151D] p-1 text-zinc-300 hover:text-white"
                    >
                      <RefreshCw className="h-3 w-3" />
                    </button>
                  </>
                ) : null}

                {window.vanguardDesktop?.revealInExplorer ? (
                  <button
                    type="button"
                    onClick={() => window.vanguardDesktop?.revealInExplorer?.(scanResult.workspace_path)}
                    title={lang === 'ru' ? 'Открыть в Проводнике Windows' : 'Reveal in Explorer'}
                    className="rounded border border-[#242936] bg-[#12151D] p-1 text-zinc-300 hover:text-white"
                  >
                    <ExternalLink className="h-3 w-3" />
                  </button>
                ) : null}
              </div>
            </div>

            <div className="flex-1 divide-y divide-[#151821] overflow-y-auto">
              {explorerMode === 'search' ? (
                <div className="space-y-2.5 p-2.5">
                  <form onSubmit={handleSearchProject} className="space-y-2">
                    <div className="flex items-center gap-1">
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder={lang === 'ru' ? 'Найти текст в проекте…' : 'Search in project…'}
                        className="w-full rounded border border-[#242936] bg-[#090A0E] px-2.5 py-1.5 font-mono text-xs text-zinc-100 placeholder-zinc-500 focus:border-[#F05032] focus:outline-none"
                      />
                      <button
                        type="button"
                        onClick={() => setSearchCaseSensitive((v) => !v)}
                        title={lang === 'ru' ? 'Учитывать регистр' : 'Match case'}
                        className={`shrink-0 rounded border px-2 py-1.5 font-mono text-[11px] font-semibold transition ${
                          searchCaseSensitive
                            ? 'border-[#F05032] bg-[#F05032]/20 text-[#FF8A73]'
                            : 'border-[#242936] bg-[#12151D] text-zinc-400 hover:text-zinc-200'
                        }`}
                      >
                        Aa
                      </button>
                    </div>
                    <button
                      type="submit"
                      disabled={searching || !searchQuery.trim()}
                      className="w-full rounded bg-[#F05032] py-1.5 text-xs font-semibold text-white transition hover:bg-[#DC4225] disabled:opacity-40"
                    >
                      {searching
                        ? lang === 'ru'
                          ? 'Поиск…'
                          : 'Searching…'
                        : lang === 'ru'
                          ? 'Найти совпадения'
                          : 'Find matches'}
                    </button>
                  </form>

                  {searchMeta ? (
                    <p className="font-mono text-[10px] text-zinc-500">
                      {lang === 'ru'
                        ? `Найдено: ${searchResults?.length || 0} (проверено файлов: ${searchMeta.files})${searchMeta.truncated ? ' · показаны первые' : ''}`
                        : `Found ${searchResults?.length || 0} across ${searchMeta.files} files${searchMeta.truncated ? ' (truncated)' : ''}`}
                    </p>
                  ) : null}

                  <div className="divide-y divide-[#171A23] overflow-hidden rounded-lg border border-[#1D212B] bg-[#0B0D12]">
                    {searchResults === null ? (
                      <p className="p-3 text-center text-[11px] text-zinc-500">
                        {lang === 'ru'
                          ? 'Введите строку, имя функции или переменную.'
                          : 'Type a string, function name, or variable.'}
                      </p>
                    ) : searchResults.length === 0 ? (
                      <p className="p-3 text-center text-[11px] text-zinc-500">
                        {lang === 'ru' ? 'Совпадений не найдено.' : 'No matches found.'}
                      </p>
                    ) : (
                      searchResults.map((m, idx) => (
                        <button
                          key={`${m.file_path}:${m.line}:${idx}`}
                          type="button"
                          onClick={() => void loadFile(scanResult.workspace_path, m.file_path, m.line)}
                          className="w-full px-2.5 py-2 text-left transition hover:bg-[#151925]"
                        >
                          <div className="flex items-center justify-between gap-2 font-mono text-[10px]">
                            <span className="truncate text-[#FF8A73]">{m.file_path}</span>
                            <span className="shrink-0 text-zinc-500">:{m.line}</span>
                          </div>
                          <p className="mt-0.5 truncate font-mono text-[11px] text-zinc-300">
                            {m.preview}
                          </p>
                        </button>
                      ))
                    )}
                  </div>
                </div>
              ) : explorerMode === 'files' ? (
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
                      <div
                        key={entry.path}
                        className="group flex items-center justify-between gap-1 px-3 py-2 text-zinc-300 hover:bg-[#13161F]"
                      >
                        <button
                          type="button"
                          onClick={() => browseSubfolder(entry.path)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left font-mono text-xs"
                        >
                          <ChevronRight className="h-3 w-3 shrink-0 text-zinc-500" />
                          <Folder className="h-3.5 w-3.5 shrink-0 text-[#F05032]" />
                          <span className="truncate">{entry.name}</span>
                        </button>
                        <div className="hidden shrink-0 items-center gap-0.5 group-hover:flex">
                          <button
                            type="button"
                            onClick={(e) => void handleRenameEntry(entry, e)}
                            title={lang === 'ru' ? 'Переименовать' : 'Rename'}
                            className="rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-100"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => void handleDeleteEntry(entry, e)}
                            title={lang === 'ru' ? 'Удалить' : 'Delete'}
                            className="rounded p-0.5 text-zinc-500 hover:bg-red-500/20 hover:text-red-400"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div
                        key={entry.path}
                        className={`group flex items-center justify-between gap-1 px-3 py-2 transition ${
                          selectedFile === entry.name || selectedFile?.endsWith(`/${entry.name}`)
                            ? 'bg-[#181C26] text-white'
                            : 'text-zinc-400 hover:bg-[#13161F] hover:text-zinc-200'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => void loadFile(scanResult.workspace_path, entry.path)}
                          className="flex min-w-0 flex-1 items-center gap-2 text-left font-mono text-xs"
                        >
                          <FileCode2 className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                          <span className="truncate">{entry.name}</span>
                        </button>
                        <div className="flex shrink-0 items-center gap-1">
                          <span className="font-mono text-[10px] text-zinc-600 tabular-nums group-hover:hidden">
                            {entry.size > 1024 ? `${(entry.size / 1024).toFixed(1)}K` : `${entry.size}B`}
                          </span>
                          <div className="hidden items-center gap-0.5 group-hover:flex">
                            <button
                              type="button"
                              onClick={(e) => void handleRenameEntry(entry, e)}
                              title={lang === 'ru' ? 'Переименовать' : 'Rename'}
                              className="rounded p-0.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-100"
                            >
                              <Pencil className="h-3 w-3" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => void handleDeleteEntry(entry, e)}
                              title={lang === 'ru' ? 'Удалить' : 'Delete'}
                              className="rounded p-0.5 text-zinc-500 hover:bg-red-500/20 hover:text-red-400"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </div>
                        </div>
                      </div>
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
                        onClick={() => void loadFile(scanResult.workspace_path, risk.file_path)}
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
                        onClick={() => void loadFile(scanResult.workspace_path, entry.path)}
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

          {/* Right Full Monaco Code Editor + Live Security Problems Panel */}
          <div className="vg-panel flex h-[700px] flex-col overflow-hidden rounded-xl lg:col-span-9">
            {/* VS Code Open File Tabs with Dirty Indicator */}
            {openTabs.length > 0 ? (
              <div className="flex items-center gap-0.5 overflow-x-auto border-b border-[#1D212B] bg-[#090B0F] px-1.5 pt-1">
                {openTabs.map((tab) => {
                  const isActive = selectedFile === tab;
                  const dirty = isFileDirty(tab);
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
                        onClick={() => void loadFile(scanResult.workspace_path, tab)}
                        className="flex max-w-[160px] items-center gap-1.5 truncate"
                        title={tab}
                      >
                        {dirty ? (
                          <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#F05032]" />
                        ) : null}
                        <span className="truncate">{tabName}</span>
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

            {/* IDE Breadcrumbs + Save / Live Audit Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1D212B] bg-[#0C0E13] px-3.5 py-1.5 text-xs">
              <div className="flex min-w-0 items-center gap-1.5 font-mono text-[11px] text-zinc-400">
                <span className="truncate text-zinc-500">{workspaceLabel}</span>
                {selectedFile?.split('/').map((part, i, arr) => (
                  <React.Fragment key={`${part}-${i}`}>
                    <ChevronRight className="h-3 w-3 shrink-0 text-zinc-600" />
                    <span className={i === arr.length - 1 ? 'truncate font-medium text-zinc-100' : 'truncate'}>
                      {part}
                    </span>
                  </React.Fragment>
                ))}
              </div>

              {selectedFile ? (
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-[10px] text-zinc-500 tabular-nums">
                    {lang === 'ru'
                      ? `Стр ${cursorPos.line}, Кол ${cursorPos.column}`
                      : `Ln ${cursorPos.line}, Col ${cursorPos.column}`}
                  </span>

                  <span
                    className={`rounded px-2 py-0.5 font-mono text-[10px] tabular-nums ${
                      auditingLive
                        ? 'bg-amber-500/15 text-amber-300'
                        : liveFindings.length > 0
                          ? 'bg-[#F05032]/15 text-[#FF8A73]'
                          : 'bg-emerald-500/15 text-emerald-400'
                    }`}
                  >
                    {auditingLive
                      ? lang === 'ru'
                        ? 'Аудит…'
                        : 'Auditing…'
                      : liveFindings.length > 0
                        ? lang === 'ru'
                          ? `Угроз: ${liveFindings.length}`
                          : `${liveFindings.length} issues`
                        : lang === 'ru'
                          ? 'Чисто ✓'
                          : 'Clean ✓'}
                  </span>

                  {isFileDirty(selectedFile) ? (
                    <button
                      type="button"
                      onClick={handleRevertCurrentFile}
                      title={lang === 'ru' ? 'Откатить к версии на диске' : 'Revert to saved file'}
                      className="inline-flex items-center gap-1 rounded border border-[#262B38] bg-[#131620] px-2 py-1 text-[11px] text-zinc-300 hover:text-white"
                    >
                      <RotateCcw className="h-3 w-3" />
                      <span>{lang === 'ru' ? 'Откатить' : 'Revert'}</span>
                    </button>
                  ) : null}

                  <button
                    type="button"
                    disabled={savingFile || !isFileDirty(selectedFile)}
                    onClick={() => void handleSaveCurrentFile()}
                    className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-[11px] font-semibold transition disabled:opacity-40 ${
                      isFileDirty(selectedFile)
                        ? 'bg-[#F05032] text-white hover:bg-[#DC4225]'
                        : 'border border-[#242936] bg-[#12151D] text-zinc-400'
                    }`}
                  >
                    <Save className="h-3 w-3" />
                    <span>
                      {savingFile
                        ? '…'
                        : lang === 'ru'
                          ? 'Сохранить (Ctrl+S)'
                          : 'Save (Ctrl+S)'}
                    </span>
                  </button>
                </div>
              ) : null}
            </div>

            {/* Real Monaco Code Editor */}
            <div className="min-h-0 flex-1 overflow-hidden bg-[#090A0E]">
              {loadingFile ? (
                <div className="flex h-full items-center justify-center font-mono text-xs text-zinc-500">
                  {lang === 'ru' ? 'Открытие файла в редакторе…' : 'Opening file in editor…'}
                </div>
              ) : !selectedFile ? (
                <div className="flex h-full items-center justify-center p-12 text-center text-xs text-zinc-500">
                  {lang === 'ru'
                    ? 'Выберите файл в проводнике слева или создайте новый, чтобы редактировать код с живым аудитом безопасности.'
                    : 'Select a file in the explorer or create a new one to code with live security auditing.'}
                </div>
              ) : (
                <Suspense
                  fallback={
                    <div className="flex h-full items-center justify-center font-mono text-xs text-zinc-500">
                      {lang === 'ru' ? 'Загрузка редактора кода…' : 'Loading code editor…'}
                    </div>
                  }
                >
                  <VanguardCodeEditor
                    filePath={selectedFile}
                    value={activeContent}
                    findings={liveFindings}
                    lang={lang}
                    focusLine={focusTarget?.line ?? null}
                    focusToken={focusTarget?.token}
                    onChange={handleEditorChange}
                    onSave={() => void handleSaveCurrentFile()}
                    onCursorChange={(line, column) => setCursorPos({ line, column })}
                  />
                </Suspense>
              )}
            </div>

            {/* Collapsible VS Code Bottom Problems Panel (Live File + Project) */}
            <div className="border-t border-[#1D212B] bg-[#0B0D12]">
              <div className="flex items-center justify-between px-3 py-1.5">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider">
                  <button
                    type="button"
                    onClick={() => {
                      setProblemsTab('file');
                      setProblemsExpanded(true);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 transition ${
                      problemsTab === 'file'
                        ? 'bg-[#191D28] text-white'
                        : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    <span>{lang === 'ru' ? 'Текущий файл' : 'Active File'}</span>
                    <span className="rounded-full bg-[#F05032]/20 px-1.5 font-mono text-[10px] text-[#FF8A73] tabular-nums">
                      {liveFindings.length}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setProblemsTab('project');
                      setProblemsExpanded(true);
                    }}
                    className={`inline-flex items-center gap-1.5 rounded px-2 py-0.5 transition ${
                      problemsTab === 'project'
                        ? 'bg-[#191D28] text-white'
                        : 'text-zinc-500 hover:text-zinc-200'
                    }`}
                  >
                    <span>{lang === 'ru' ? 'Весь проект' : 'Workspace'}</span>
                    <span className="rounded-full bg-zinc-800 px-1.5 font-mono text-[10px] text-zinc-300 tabular-nums">
                      {scanResult.findings_preview.length}
                    </span>
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() => setProblemsExpanded((v) => !v)}
                  className="rounded p-1 text-zinc-500 hover:bg-[#161922] hover:text-zinc-200"
                >
                  {problemsExpanded ? (
                    <ChevronDown className="h-3.5 w-3.5" />
                  ) : (
                    <ChevronUp className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {problemsExpanded ? (
                <div className="max-h-48 divide-y divide-[#151821] overflow-y-auto border-t border-[#151821]">
                  {problemsTab === 'file' ? (
                    liveFindings.length === 0 ? (
                      <p className="px-4 py-3 text-xs text-emerald-400">
                        {lang === 'ru'
                          ? 'В текущем файле уязвимостей не обнаружено. Продолжайте писать код — проверка работает в реальном времени.'
                          : 'No vulnerabilities detected in the active file. Live security auditing stays active as you type.'}
                      </p>
                    ) : (
                      liveFindings.map((f) => {
                        const lineNo = f.line_start || 1;
                        return (
                          <div
                            key={`${f.fingerprint}-${lineNo}`}
                            className="space-y-1.5 px-3.5 py-2.5 text-xs hover:bg-[#12151E]"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <button
                                type="button"
                                onClick={() => setFocusTarget({ line: lineNo, token: Date.now() })}
                                className="flex min-w-0 items-center gap-2 text-left"
                              >
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-[#F05032]" />
                                <SeverityBadge severity={f.severity} />
                                {f.owasp ? (
                                  <span className="rounded border border-[#242936] bg-[#090A0E] px-1.5 py-0.5 font-mono text-[10px] text-zinc-300">
                                    {f.owasp}
                                  </span>
                                ) : null}
                                <span className="truncate font-medium text-zinc-100 hover:underline">
                                  {f.title}
                                </span>
                              </button>

                              <div className="flex shrink-0 items-center gap-1.5">
                                <span className="font-mono text-[11px] text-zinc-500 tabular-nums">
                                  {lang === 'ru' ? `стр. ${lineNo}` : `ln ${lineNo}`}
                                </span>
                                {f.suggested_fix && !f.suggested_fix.includes('[REDACTED') ? (
                                  <button
                                    type="button"
                                    disabled={patchingLine === lineNo}
                                    onClick={() =>
                                      void handleApplyPatchToDisk(lineNo, f.suggested_fix || '')
                                    }
                                    className="inline-flex items-center gap-1 rounded bg-[#F05032] px-2 py-0.5 text-[10px] font-semibold text-white hover:bg-[#DC4225] disabled:opacity-50"
                                  >
                                    <Wrench className="h-2.5 w-2.5" />
                                    <span>{lang === 'ru' ? 'Исправить' : 'Quick Fix'}</span>
                                  </button>
                                ) : null}
                                {f.suggested_fix ? (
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
                                    className="inline-flex items-center gap-1 rounded border border-emerald-500/30 bg-[#090A0E] px-1.5 py-0.5 text-[10px] text-emerald-300 hover:bg-emerald-500/15"
                                  >
                                    {copiedFixLine === lineNo ? (
                                      <Check className="h-2.5 w-2.5" />
                                    ) : (
                                      <Copy className="h-2.5 w-2.5" />
                                    )}
                                  </button>
                                ) : null}
                              </div>
                            </div>

                            {f.attack_scenario ? (
                              <p className="pl-5 text-[11px] leading-relaxed text-amber-200/85">
                                <strong className="text-amber-300">
                                  {lang === 'ru' ? 'Сценарий атаки: ' : 'Attack: '}
                                </strong>
                                {f.attack_scenario}
                              </p>
                            ) : null}
                            {f.recommendation ? (
                              <p className="flex items-start gap-1 pl-5 text-[11px] text-emerald-300/90">
                                <Sparkles className="mt-0.5 h-3 w-3 shrink-0" />
                                <span>{f.recommendation}</span>
                              </p>
                            ) : null}
                          </div>
                        );
                      })
                    )
                  ) : scanResult.findings_preview.length === 0 ? (
                    <p className="px-4 py-3 text-xs text-emerald-400">
                      {lang === 'ru'
                        ? 'Уязвимостей в проверенных файлах не обнаружено.'
                        : 'No vulnerabilities detected across scanned files.'}
                    </p>
                  ) : (
                    scanResult.findings_preview.slice(0, 60).map((f) => (
                      <button
                        key={`${f.fingerprint}-${f.file_path}-${f.line_start}`}
                        type="button"
                        onClick={() =>
                          void loadFile(scanResult.workspace_path, f.file_path, f.line_start || 1)
                        }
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
