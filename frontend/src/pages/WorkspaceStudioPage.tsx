import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowUp,
  Check,
  Copy,
  ExternalLink,
  FileCode2,
  Folder,
  FolderOpen,
  HardDrive,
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
}

export const WorkspaceStudioPage: React.FC<WorkspaceStudioPageProps> = ({
  lang,
  onOpenScanDetail,
}) => {
  const { pushToast } = useToast();
  const [presets, setPresets] = useState<WorkspacePreset[]>([]);
  const [targetPath, setTargetPath] = useState('');
  const [scanning, setScanning] = useState(false);
  const [scanResult, setScanResult] = useState<LocalScanResult | null>(null);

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

  // Disk Browser Modal state (fallback when not using Electron native OS dialog)
  const [browserOpen, setBrowserOpen] = useState(false);
  const [browserPath, setBrowserPath] = useState('');
  const [browserParent, setBrowserParent] = useState<string | null>(null);
  const [browserItems, setBrowserItems] = useState<WorkspaceEntry[]>([]);

  useEffect(() => {
    api
      .getWorkspacePresets()
      .then((res) => {
        setPresets(res.presets);
        const initial = res.presets[0]?.path || res.default_root;
        setTargetPath(initial);
        runAuditOnFolder(initial, true);
      })
      .catch(() => {});
  }, []);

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
          ? `Патч применён к ${updated.file_path}:${lineNumber} — рейтинг ${refreshed.telemetry.grade}`
          : `Patched ${updated.file_path}:${lineNumber} on disk — Grade ${refreshed.telemetry.grade}`,
        'success',
      );
    } catch (err) {
      pushToast(err instanceof Error ? err.message : 'Failed to patch file on disk', 'error');
    } finally {
      setPatchingLine(null);
    }
  };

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

  const runAuditOnFolder = async (folderPath: string, silent = false) => {
    if (!folderPath.trim()) return;
    setScanning(true);
    try {
      const [res, listing] = await Promise.all([
        api.scanLocalDirectory(folderPath.trim()),
        api.browseWorkspace(folderPath.trim()),
      ]);
      setScanResult(res);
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

      if (!silent) {
        pushToast(
          lang === 'ru'
            ? `Проверено ${res.telemetry.files_scanned} файлов за ${res.telemetry.duration_ms} мс — найдено ${res.scan.total_findings}`
            : `Scanned ${res.telemetry.files_scanned} files in ${res.telemetry.duration_ms} ms — ${res.scan.total_findings} findings`,
          'success',
        );
      }
    } catch (err) {
      if (!silent) {
        pushToast(err instanceof Error ? err.message : 'Local folder scan failed', 'error');
      }
    } finally {
      setScanning(false);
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
    if (grade === 'C') return 'text-yellow-300 border-yellow-500/35 bg-yellow-500/10';
    return 'text-[#FF7A61] border-[#F05032]/40 bg-[#F05032]/12';
  };

  const findingsByLine = new Map<number, WorkspaceFilePreview['findings']>();
  if (filePreview) {
    for (const f of filePreview.findings) {
      const ln = f.line_start || 1;
      const cur = findingsByLine.get(ln) || [];
      cur.push(f);
      findingsByLine.set(ln, cur);
    }
  }

  return (
    <div className="vg-page-enter space-y-4">
      {/* Compact Desktop IDE Header */}
      <div className="vg-panel rounded-xl p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-[#F05032]/35 bg-[#F05032]/12 text-[#F05032]">
              <HardDrive className="h-4 w-4" />
            </div>
            <div>
              <h1 className="text-sm font-semibold text-zinc-100">
                {lang === 'ru'
                  ? 'IDE Инспектор и Локальный Сканер Диска'
                  : 'Desktop Workspace IDE & Local Disk Scanner'}
              </h1>
              <p className="text-xs text-zinc-500">
                {lang === 'ru'
                  ? 'Прямой AST, CVE, IaC и Shannon-Entropy анализ любой локальной папки с маскированием секретов'
                  : 'Direct AST, CVE, IaC & Shannon-Entropy analysis of any local folder with inline masked code'}
              </p>
            </div>
          </div>

          {/* Preset Quick Pills */}
          <div className="flex flex-wrap items-center gap-1.5">
            {presets.slice(0, 4).map((pr) => (
              <button
                key={pr.path}
                type="button"
                onClick={() => {
                  setTargetPath(pr.path);
                  runAuditOnFolder(pr.path);
                }}
                className={`rounded-md border px-2.5 py-1 font-mono text-[11px] transition ${
                  targetPath === pr.path
                    ? 'border-[#F05032]/60 bg-[#F05032]/15 text-white'
                    : 'border-[#1D212B] bg-[#0B0C10] text-zinc-400 hover:border-zinc-700 hover:text-zinc-200'
                }`}
              >
                {pr.label.split(' ')[0]}
              </button>
            ))}
          </div>
        </div>

        {/* Folder Path Input + Native Picker + Scan Button */}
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
              placeholder="C:\path\to\local\repository…"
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
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-4 py-2 text-xs font-semibold text-white shadow-sm shadow-[#F05032]/25 transition hover:bg-[#DC4225] disabled:opacity-50"
          >
            <Play className="h-3.5 w-3.5" />
            <span>
              {scanning
                ? lang === 'ru'
                  ? 'Сканирование…'
                  : 'Auditing…'
                : lang === 'ru'
                  ? 'Глубокий аудит'
                  : 'Deep Audit'}
            </span>
          </button>
        </div>

        {/* Telemetry Ribbon */}
        {scanResult ? (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#1D212B] pt-3 text-xs">
            <div className="flex flex-wrap items-center gap-3 font-mono tabular-nums">
              <span
                className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-0.5 font-semibold ${gradeColor(
                  scanResult.telemetry.grade,
                )}`}
              >
                Grade {scanResult.telemetry.grade} · {scanResult.telemetry.security_score}/100
              </span>
              <span className="text-zinc-400">
                <strong className="text-zinc-200">{scanResult.telemetry.files_scanned}</strong> files
              </span>
              <span className="text-zinc-400">
                <strong className="text-zinc-200">{scanResult.telemetry.lines_scanned}</strong> LOC
              </span>
              <span className="text-zinc-400">
                <strong className="text-zinc-200">{scanResult.telemetry.ast_nodes_analyzed}</strong> AST nodes
              </span>
              <span className="text-emerald-400">{scanResult.telemetry.duration_ms} ms</span>
            </div>

            <button
              type="button"
              onClick={() => onOpenScanDetail(scanResult.scan.id)}
              className="font-mono text-[11px] text-[#FF8A73] hover:underline"
            >
              {lang === 'ru'
                ? `Открыть отчёт скана #${scanResult.scan.id.slice(0, 8)} →`
                : `Open persisted scan #${scanResult.scan.id.slice(0, 8)} →`}
            </button>
          </div>
        ) : null}
      </div>

      {/* Split-Pane IDE Workbench: File Risk Tree (Left) + Inline Annotated Source Code (Right) */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* Left File Risk Tree & Folder Explorer */}
        <div className="vg-panel flex max-h-[660px] flex-col overflow-hidden rounded-xl lg:col-span-4">
          <div className="flex items-center justify-between gap-2 border-b border-[#1D212B] bg-[#0C0E13] px-3 py-2">
            <div className="inline-flex rounded-md border border-[#1D212B] bg-[#08090C] p-0.5 font-mono text-[10px]">
              <button
                type="button"
                onClick={() => setExplorerMode('risk')}
                className={`rounded px-2 py-1 transition ${
                  explorerMode === 'risk'
                    ? 'bg-[#F05032] font-semibold text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {lang === 'ru' ? 'Карта риска' : 'Risk Map'} ({scanResult?.telemetry.file_risk_map.length ?? 0})
              </button>
              <button
                type="button"
                onClick={() => setExplorerMode('files')}
                className={`rounded px-2 py-1 transition ${
                  explorerMode === 'files'
                    ? 'bg-[#F05032] font-semibold text-white'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {lang === 'ru' ? 'Папки' : 'Folders'}
              </button>
            </div>

            {window.vanguardDesktop?.revealInExplorer && scanResult ? (
              <button
                type="button"
                onClick={() => window.vanguardDesktop?.revealInExplorer?.(scanResult.workspace_path)}
                title={lang === 'ru' ? 'Открыть папку в Проводнике Windows' : 'Reveal in OS Explorer'}
                className="inline-flex items-center gap-1 rounded border border-[#242936] bg-[#12151D] px-2 py-1 font-mono text-[10px] text-zinc-300 hover:border-zinc-500 hover:text-white"
              >
                <ExternalLink className="h-3 w-3" />
                <span>Explorer</span>
              </button>
            ) : null}
          </div>

          <div className="flex-1 divide-y divide-[#171A22] overflow-y-auto">
            {explorerMode === 'files' ? (
              <>
                {explorerParent && scanResult && explorerPath !== scanResult.workspace_path ? (
                  <button
                    type="button"
                    onClick={() => browseSubfolder(explorerParent)}
                    className="flex w-full items-center gap-2 bg-[#0B0D12] px-3.5 py-2 text-left font-mono text-xs text-zinc-400 hover:bg-[#141720] hover:text-zinc-200"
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
                      className="flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left text-zinc-300 hover:bg-[#13161F]"
                    >
                      <span className="flex min-w-0 items-center gap-2 font-mono text-xs">
                        <Folder className="h-3.5 w-3.5 shrink-0 text-[#F05032]" />
                        <span className="truncate">{entry.name}/</span>
                      </span>
                      {entry.is_git_repo ? (
                        <span className="rounded border border-emerald-500/30 bg-emerald-500/10 px-1.5 py-0.5 font-mono text-[9px] text-emerald-400">
                          git
                        </span>
                      ) : null}
                    </button>
                  ) : (
                    <button
                      key={entry.path}
                      type="button"
                      onClick={() => scanResult && loadFile(scanResult.workspace_path, entry.path)}
                      className={`flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left transition ${
                        filePreview && entry.path.endsWith(filePreview.file_path.replace(/\//g, '\\')) ||
                        selectedFile === entry.name
                          ? 'bg-[#171B25] text-white'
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
                {scanResult && scanResult.telemetry.file_risk_map.length > 0 ? (
                  scanResult.telemetry.file_risk_map.map((risk) => {
                    const active = selectedFile === risk.file_path;
                    return (
                      <button
                        key={risk.file_path}
                        type="button"
                        onClick={() => loadFile(scanResult.workspace_path, risk.file_path)}
                        className={`flex w-full items-center justify-between gap-2 px-3.5 py-2.5 text-left transition ${
                          active ? 'bg-[#171B25] text-white' : 'text-zinc-300 hover:bg-[#13161F]'
                        }`}
                      >
                        <div className="flex min-w-0 items-center gap-2">
                          <FileCode2
                            className={`h-3.5 w-3.5 shrink-0 ${
                              risk.critical > 0
                                ? 'text-red-400'
                                : risk.high > 0
                                  ? 'text-orange-400'
                                  : 'text-yellow-300'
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
                  })
                ) : null}

                {/* Clean files in current folder */}
                {dirEntries
                  .filter(
                    (e) =>
                      !e.is_dir &&
                      !scanResult?.telemetry.file_risk_map.some((r) => r.file_path === e.name),
                  )
                  .slice(0, 20)
                  .map((entry) => (
                    <button
                      key={entry.path}
                      type="button"
                      onClick={() =>
                        scanResult && loadFile(scanResult.workspace_path, entry.path)
                      }
                      className={`flex w-full items-center justify-between gap-2 px-3.5 py-2 text-left transition ${
                        selectedFile === entry.name
                          ? 'bg-[#171B25] text-white'
                          : 'text-zinc-500 hover:bg-[#13161F] hover:text-zinc-300'
                      }`}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-500/70" />
                        <span className="truncate font-mono text-xs">{entry.name}</span>
                      </div>
                      <span className="font-mono text-[10px] text-emerald-500/70">clean</span>
                    </button>
                  ))}
              </>
            )}
          </div>
        </div>

        {/* Right Code Inspector with Multi-Tabs, Inline CWE & Apply-to-Disk Patching */}
        <div className="vg-panel flex max-h-[660px] flex-col overflow-hidden rounded-xl lg:col-span-8">
          {openTabs.length > 0 ? (
            <div className="flex items-center gap-1 overflow-x-auto border-b border-[#1D212B] bg-[#090B0F] px-2 pt-1.5">
              {openTabs.map((tab) => {
                const isActive = selectedFile === tab;
                const tabName = tab.split('/').pop() || tab;
                return (
                  <div
                    key={tab}
                    className={`group flex shrink-0 items-center gap-1.5 rounded-t-md border-t-2 px-2.5 py-1.5 font-mono text-[11px] transition ${
                      isActive
                        ? 'border-[#F05032] bg-[#0C0E13] text-white'
                        : 'border-transparent text-zinc-500 hover:bg-[#11141C] hover:text-zinc-300'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => scanResult && loadFile(scanResult.workspace_path, tab)}
                      className="max-w-[160px] truncate"
                      title={tab}
                    >
                      {tabName}
                    </button>
                    <button
                      type="button"
                      onClick={() => closeTab(tab)}
                      aria-label={`Close ${tabName}`}
                      className="rounded p-0.5 text-zinc-600 hover:bg-zinc-800 hover:text-zinc-200"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </div>
                );
              })}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#1D212B] bg-[#0C0E13] px-4 py-2">
            <div className="flex items-center gap-2 font-mono text-xs">
              <FileCode2 className="h-3.5 w-3.5 text-[#F05032]" />
              <span className="font-medium text-zinc-200">
                {filePreview?.file_path || (lang === 'ru' ? 'Выберите файл' : 'Select a file')}
              </span>
              {filePreview ? (
                <span className="text-[11px] text-zinc-500 tabular-nums">
                  ({filePreview.total_lines} lines · {filePreview.findings.length} issues · secrets masked)
                </span>
              ) : null}
            </div>
            <span className="rounded border border-emerald-500/25 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-400">
              LOCAL REDACTION ACTIVE
            </span>
          </div>

          <div className="flex-1 overflow-auto bg-[#090A0E] font-mono text-xs">
            {loadingFile ? (
              <div className="p-8 text-center text-zinc-500">Reading &amp; redacting source file…</div>
            ) : !filePreview ? (
              <div className="p-12 text-center text-zinc-500">
                {lang === 'ru'
                  ? 'Выберите файл слева для инспекции исходного кода и уязвимых строк.'
                  : 'Select a file from the explorer to inspect annotated source lines.'}
              </div>
            ) : (
              <div className="divide-y divide-[#12141C]">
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
                            : 'hover:bg-[#0E1017]'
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
                          className="border-y border-[#F05032]/30 bg-[#131116] px-4 py-3 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex flex-wrap items-center gap-2">
                              <AlertTriangle className="h-3.5 w-3.5 text-[#F05032]" />
                              <SeverityBadge severity={f.severity} />
                              <span className="rounded bg-[#090A0E] px-1.5 py-0.5 font-mono text-[11px] text-[#FF8A73]">
                                {f.cwe}
                              </span>
                              <span className="font-sans font-semibold text-zinc-100">
                                {f.title}
                              </span>
                            </div>
                            <span className="font-mono text-[11px] text-zinc-500">{f.rule_id}</span>
                          </div>

                          <p className="mt-1.5 font-sans text-xs leading-relaxed text-zinc-300">
                            {f.description}
                          </p>

                          <div className="mt-2 rounded-lg border border-emerald-500/25 bg-emerald-500/5 p-2.5">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <span className="inline-flex items-center gap-1 font-sans text-[11px] font-medium text-emerald-400">
                                <Sparkles className="h-3 w-3" />
                                {f.recommendation}
                              </span>
                              {f.suggested_fix ? (
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    disabled={
                                      patchingLine === lineNo || f.suggested_fix.includes('[REDACTED')
                                    }
                                    onClick={() =>
                                      handleApplyPatchToDisk(lineNo, f.suggested_fix || '')
                                    }
                                    className="inline-flex shrink-0 items-center gap-1 rounded bg-[#F05032] px-2.5 py-0.5 font-sans text-[10px] font-semibold text-white transition hover:bg-[#DC4225] disabled:opacity-50"
                                  >
                                    <Wrench className="h-3 w-3" />
                                    <span>
                                      {patchingLine === lineNo
                                        ? lang === 'ru'
                                          ? 'Применение…'
                                          : 'Patching…'
                                        : lang === 'ru'
                                          ? 'Применить в файл'
                                          : 'Apply to disk'}
                                    </span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      navigator.clipboard.writeText(f.suggested_fix || '');
                                      setCopiedFixLine(lineNo);
                                      pushToast('Secure patch copied to clipboard', 'info');
                                      setTimeout(() => setCopiedFixLine(null), 1500);
                                    }}
                                    className="inline-flex shrink-0 items-center gap-1 rounded border border-emerald-500/30 bg-[#090A0E] px-2 py-0.5 text-[10px] text-emerald-300 hover:bg-emerald-500/15"
                                  >
                                    {copiedFixLine === lineNo ? (
                                      <Check className="h-3 w-3" />
                                    ) : (
                                      <Copy className="h-3 w-3" />
                                    )}
                                    <span>Copy</span>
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
        </div>
      </div>

      {/* Built-in Disk Directory Navigator Modal */}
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
                <span>{lang === 'ru' ? 'На уровень выше' : 'Up one level'}</span>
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
              {lang === 'ru' ? 'Сканировать эту папку' : 'Scan this folder'}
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
                      git repo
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
