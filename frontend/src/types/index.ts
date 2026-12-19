export type Severity = 'CRITICAL' | 'HIGH' | 'MEDIUM' | 'LOW' | 'INFO' | 'UNKNOWN';
export type FindingStatus = 'OPEN' | 'CONFIRMED' | 'RESOLVED' | 'IGNORED';
export type ScanStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'PARTIAL' | 'FAILED';
export type ToolStatus = 'PENDING' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'SKIPPED';

export interface User {
  id: string;
  email: string;
  full_name: string | null;
  created_at: string;
}

export interface AuthResponse {
  access_token: string;
  token_type: string;
  expires_at: string;
  user: User;
  scopes?: string[] | null;
}

export interface CliToken {
  id: string;
  name: string;
  token_prefix: string;
  scopes: string[];
  expires_at: string;
  revoked_at: string | null;
  last_used_at: string | null;
  created_at: string;
  token?: string;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  repository_name: string;
  branch: string | null;
  commit_hash: string | null;
  created_at: string;
  updated_at: string;
  scans_count: number;
  open_findings_count: number;
  critical_count: number;
  high_count: number;
  last_scan_status: ScanStatus | null;
  last_scan_at: string | null;
}

export interface ScanTool {
  id: string;
  tool_name: string;
  tool_version: string | null;
  status: ToolStatus;
  duration_ms: number | null;
  findings_count: number;
  error_message: string | null;
}

export interface SeverityCounts {
  CRITICAL: number;
  HIGH: number;
  MEDIUM: number;
  LOW: number;
  INFO: number;
  UNKNOWN: number;
}

export interface Scan {
  id: string;
  project_id: string;
  project_name: string | null;
  status: ScanStatus;
  commit_hash: string | null;
  branch: string | null;
  started_at: string;
  finished_at: string | null;
  created_at: string;
  total_findings: number;
  severity_counts: SeverityCounts;
  tools: ScanTool[];
}

export interface FindingStatusHistory {
  id: string;
  old_status: FindingStatus;
  new_status: FindingStatus;
  comment: string | null;
  changed_at: string;
}

export interface Finding {
  id: string;
  scan_id: string;
  project_id: string;
  project_name: string | null;
  fingerprint: string;
  tool: string;
  rule_id: string;
  title: string;
  description: string;
  severity: Severity;
  raw_severity: string;
  file_path: string;
  line_start: number | null;
  line_end: number | null;
  recommendation: string | null;
  status: FindingStatus;
  detected_at: string;
  status_history: FindingStatusHistory[];
}

export interface ScanComparison {
  base_scan_id: string;
  target_scan_id: string;
  new_findings: Finding[];
  persisting_findings: Finding[];
  resolved_findings: Finding[];
  summary: {
    base_total: number;
    target_total: number;
    net_change: number;
    new_count: number;
    persisting_count: number;
    resolved_count: number;
  };
  severity_delta: Record<Severity, number>;
}

export interface DashboardSummary {
  total_projects: number;
  total_scans: number;
  total_findings: number;
  open_findings: number;
  by_severity: SeverityCounts;
  by_tool: Record<string, number>;
  by_status: Record<FindingStatus, number>;
  deltas?: {
    total: number;
    critical: number;
    high: number;
    med_low: number;
  };
  recent_scans: Scan[];
}

export interface ReportRecord {
  id: string;
  scan_id: string;
  project_id: string;
  project_name: string;
  format: string;
  scan_status: ScanStatus;
  commit_hash: string | null;
  created_at: string;
}

export interface WorkspacePreset {
  label: string;
  path: string;
  kind: string;
}

export interface WorkspaceEntry {
  name: string;
  path: string;
  is_dir: boolean;
  size: number;
  is_git_repo: boolean;
}

export interface RichInlineFinding {
  fingerprint: string;
  tool: string;
  rule_id: string;
  cwe: string;
  owasp?: string;
  category: string;
  title: string;
  description: string;
  attack_scenario?: string;
  severity: Severity;
  raw_severity: string;
  file_path: string;
  line_start: number;
  line_end: number;
  recommendation: string;
  code_snippet: string;
  suggested_fix?: string | null;
}

export interface WorkspaceFilePreview {
  file_path: string;
  total_lines: number;
  ast_nodes: number;
  lines: string[];
  content?: string;
  findings: RichInlineFinding[];
  security_score?: number;
  grade?: string;
  saved?: boolean;
}

export interface WorkspaceSearchMatch {
  file_path: string;
  line: number;
  column: number;
  preview: string;
}

export interface WorkspaceSearchResult {
  query: string;
  matches: WorkspaceSearchMatch[];
  files_searched: number;
  truncated: boolean;
}

export interface FileRiskEntry {
  file_path: string;
  total: number;
  critical: number;
  high: number;
  medium: number;
  low: number;
}

export interface LocalScanResult {
  workspace_path: string;
  repo_url?: string | null;
  project_id: string;
  scan: Scan;
  telemetry: {
    files_scanned: number;
    lines_scanned: number;
    ast_nodes_analyzed: number;
    duration_ms: number;
    security_score: number;
    grade: string;
    file_risk_map: FileRiskEntry[];
  };
  findings_preview: RichInlineFinding[];
}

export interface InstantAuditResult {
  filename: string;
  lines_scanned: number;
  ast_nodes: number;
  security_score: number;
  grade: string;
  masked_preview: string;
  findings: RichInlineFinding[];
}

export interface DesktopUpdateState {
  status:
    | 'idle'
    | 'checking'
    | 'up-to-date'
    | 'available'
    | 'downloading'
    | 'downloaded'
    | 'installing'
    | 'error';
  currentVersion: string;
  latestVersion: string | null;
  releaseNotes: string | null;
  releaseUrl: string;
  assetName: string | null;
  assetUrl: string | null;
  assetSize: number;
  downloadedPath: string | null;
  progress: number;
  error: string | null;
  checkedAt: string | null;
}

declare global {
  interface Window {
    vanguardDesktop?: {
      isDesktop: boolean;
      platform: string;
      versions?: {
        electron: string;
        chrome: string;
        node: string;
      };
      minimize: () => Promise<void>;
      toggleMaximize: () => Promise<boolean>;
      close: () => Promise<void>;
      pickDirectory: () => Promise<string | null>;
      saveReport: (defaultName: string, content: string) => Promise<string | false>;
      revealInExplorer?: (targetPath: string) => Promise<boolean>;
      getAppVersion?: () => Promise<string>;
      getUpdateState?: () => Promise<DesktopUpdateState | null>;
      checkForUpdates?: () => Promise<DesktopUpdateState | null>;
      installUpdate?: () => Promise<DesktopUpdateState | null>;
      onUpdateStatus?: (callback: (state: DesktopUpdateState) => void) => () => void;
      onMenuCommand?: (callback: (command: string) => void) => () => void;
    };
  }
}

export interface ApiEnvelope<T> {
  success: boolean;
  data: T;
  meta?: {
    page: number;
    page_size: number;
    total: number;
  };
  error?: {
    code: string;
    message: string;
    details?: unknown;
  };
}
