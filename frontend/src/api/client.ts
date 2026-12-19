import type {
  ApiEnvelope,
  AuthResponse,
  CliToken,
  DashboardSummary,
  Finding,
  FindingStatus,
  InstantAuditResult,
  LocalScanResult,
  Project,
  ReportRecord,
  Scan,
  ScanComparison,
  User,
  WorkspaceEntry,
  WorkspaceFilePreview,
  WorkspacePreset,
  WorkspaceSearchResult,
} from '../types';

const TOKEN_STORAGE_KEY = 'vanguard_access_token';
const API_BASE =
  import.meta.env.VITE_API_URL ||
  (typeof window !== 'undefined' && window.location.protocol === 'file:'
    ? 'http://127.0.0.1:8000'
    : '');

export class ApiError extends Error {
  status: number;
  code: string;

  constructor(message: string, status: number, code = 'API_ERROR') {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function getStoredToken(): string | null {
  return localStorage.getItem(TOKEN_STORAGE_KEY);
}

export function setStoredToken(token: string | null): void {
  if (token) {
    localStorage.setItem(TOKEN_STORAGE_KEY, token);
  } else {
    localStorage.removeItem(TOKEN_STORAGE_KEY);
  }
}

async function request<T>(
  path: string,
  options: RequestInit = {},
): Promise<ApiEnvelope<T>> {
  const token = getStoredToken();
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers,
  });

  const payload = (await res.json().catch(() => null)) as ApiEnvelope<T> | null;
  if (!res.ok || !payload?.success) {
    const message = payload?.error?.message || `Request failed (${res.status})`;
    const code = payload?.error?.code || `HTTP_${res.status}`;
    if (res.status === 401) {
      setStoredToken(null);
    }
    throw new ApiError(message, res.status, code);
  }

  return payload;
}

export const api = {
  // Auth
  async register(email: string, password: string, fullName?: string): Promise<AuthResponse> {
    const res = await request<AuthResponse>('/api/v1/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password, full_name: fullName || null }),
    });
    return res.data;
  },

  async login(email: string, password: string): Promise<AuthResponse> {
    const res = await request<AuthResponse>('/api/v1/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password, client_type: 'web' }),
    });
    return res.data;
  },

  async demoLogin(): Promise<AuthResponse> {
    const res = await request<AuthResponse>('/api/v1/auth/demo', {
      method: 'POST',
    });
    return res.data;
  },

  async logout(): Promise<void> {
    try {
      await request('/api/v1/auth/logout', { method: 'POST' });
    } finally {
      setStoredToken(null);
    }
  },

  async changePassword(currentPassword: string, newPassword: string): Promise<void> {
    await request('/api/v1/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ current_password: currentPassword, new_password: newPassword }),
    });
  },

  async me(): Promise<{ user: User; auth_type: string; scopes: string[] }> {
    const res = await request<{ user: User; auth_type: string; scopes: string[] }>('/api/v1/auth/me');
    return res.data;
  },

  // CLI Tokens
  async listCliTokens(): Promise<CliToken[]> {
    const res = await request<CliToken[]>('/api/v1/auth/cli-tokens');
    return res.data;
  },

  async createCliToken(name: string, scopes: string[], expiresInDays = 30): Promise<CliToken> {
    const res = await request<CliToken>('/api/v1/auth/cli-tokens', {
      method: 'POST',
      body: JSON.stringify({ name, scopes, expires_in_days: expiresInDays }),
    });
    return res.data;
  },

  async revokeCliToken(id: string): Promise<void> {
    await request(`/api/v1/auth/cli-tokens/${id}`, { method: 'DELETE' });
  },

  // Dashboard
  async getDashboardSummary(): Promise<DashboardSummary> {
    const res = await request<DashboardSummary>('/api/v1/dashboard/summary');
    return res.data;
  },

  // Projects
  async listProjects(search?: string): Promise<Project[]> {
    const params = new URLSearchParams({ page: '1', page_size: '100' });
    if (search) params.set('search', search);
    const res = await request<Project[]>(`/api/v1/projects?${params}`);
    return res.data;
  },

  async getProject(id: string): Promise<Project> {
    const res = await request<Project>(`/api/v1/projects/${id}`);
    return res.data;
  },

  async createProject(input: {
    name: string;
    description: string;
    repository_name: string;
    branch?: string;
    commit_hash?: string;
  }): Promise<Project> {
    const res = await request<Project>('/api/v1/projects', {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.data;
  },

  async updateProject(
    id: string,
    input: { name?: string; description?: string; repository_name?: string; branch?: string },
  ): Promise<Project> {
    const res = await request<Project>(`/api/v1/projects/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    });
    return res.data;
  },

  async deleteProject(id: string): Promise<void> {
    await request(`/api/v1/projects/${id}`, { method: 'DELETE' });
  },

  // Scans
  async listScans(params?: { projectId?: string; status?: string }): Promise<Scan[]> {
    const q = new URLSearchParams({ page: '1', page_size: '50' });
    if (params?.projectId) q.set('project_id', params.projectId);
    if (params?.status) q.set('status', params.status);
    const res = await request<Scan[]>(`/api/v1/scans?${q}`);
    return res.data;
  },

  async listProjectScans(projectId: string): Promise<Scan[]> {
    const res = await request<Scan[]>(`/api/v1/projects/${projectId}/scans?page=1&page_size=50`);
    return res.data;
  },

  async getScan(scanId: string): Promise<Scan> {
    const res = await request<Scan>(`/api/v1/scans/${scanId}`);
    return res.data;
  },

  async deleteScan(scanId: string): Promise<void> {
    await request(`/api/v1/scans/${scanId}`, { method: 'DELETE' });
  },

  async createScan(
    projectId: string,
    input: { commit_hash?: string; branch?: string; tools?: string[] },
  ): Promise<Scan> {
    const res = await request<Scan>(`/api/v1/projects/${projectId}/scans`, {
      method: 'POST',
      body: JSON.stringify(input),
    });
    return res.data;
  },

  async submitScanResults(
    scanId: string,
    payload: Record<string, unknown>,
    idempotencyKey: string,
  ): Promise<Scan> {
    const res = await request<Scan>(`/api/v1/scans/${scanId}/results`, {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(payload),
    });
    return res.data;
  },

  async compareScans(baseScanId: string, targetScanId: string): Promise<ScanComparison> {
    const res = await request<ScanComparison>(
      `/api/v1/scans/${baseScanId}/compare?with=${encodeURIComponent(targetScanId)}`,
    );
    return res.data;
  },

  // Findings
  async listFindings(filters?: {
    projectId?: string;
    scanId?: string;
    severity?: string;
    tool?: string;
    status?: string;
    search?: string;
    page?: number;
    pageSize?: number;
  }): Promise<{ items: Finding[]; total: number }> {
    const q = new URLSearchParams({
      page: String(filters?.page || 1),
      page_size: String(filters?.pageSize || 50),
    });
    if (filters?.scanId) q.set('scan_id', filters.scanId);
    if (filters?.severity) q.set('severity', filters.severity);
    if (filters?.tool) q.set('tool', filters.tool);
    if (filters?.status) q.set('status', filters.status);
    if (filters?.search) q.set('search', filters.search);

    const path = filters?.projectId
      ? `/api/v1/projects/${filters.projectId}/findings?${q}`
      : `/api/v1/findings?${q}`;
    const res = await request<Finding[]>(path);
    return { items: res.data, total: res.meta?.total ?? res.data.length };
  },

  async getFinding(findingId: string): Promise<Finding> {
    const res = await request<Finding>(`/api/v1/findings/${findingId}`);
    return res.data;
  },

  async updateFindingStatus(
    findingId: string,
    status: FindingStatus,
    comment?: string,
  ): Promise<Finding> {
    const res = await request<Finding>(`/api/v1/findings/${findingId}`, {
      method: 'PATCH',
      body: JSON.stringify({ status, comment: comment || null }),
    });
    return res.data;
  },

  // Reports
  async exportReport(
    scanId: string,
    format: 'json' | 'sarif' | 'html',
  ): Promise<{ report_id: string; format: string; created_at: string; content: unknown }> {
    const res = await request<{
      report_id: string;
      format: string;
      created_at: string;
      content: unknown;
    }>(`/api/v1/scans/${scanId}/report?format=${format}`);
    return res.data;
  },

  async listReports(): Promise<ReportRecord[]> {
    const res = await request<ReportRecord[]>('/api/v1/reports');
    return res.data;
  },

  // Desktop Local Workspace & Live Sandbox
  async getWorkspacePresets(): Promise<{ default_root: string; presets: WorkspacePreset[] }> {
    const res = await request<{ default_root: string; presets: WorkspacePreset[] }>(
      '/api/v1/workspace/presets',
    );
    return res.data;
  },

  async browseWorkspace(path?: string): Promise<{
    current_path: string;
    parent_path: string | null;
    entries: WorkspaceEntry[];
  }> {
    const q = path ? `?path=${encodeURIComponent(path)}` : '';
    const res = await request<{
      current_path: string;
      parent_path: string | null;
      entries: WorkspaceEntry[];
    }>(`/api/v1/workspace/browse${q}`);
    return res.data;
  },

  async readWorkspaceFile(
    rootPath: string,
    filePath: string,
    raw = false,
  ): Promise<WorkspaceFilePreview> {
    const params: Record<string, string> = { root_path: rootPath, file_path: filePath };
    if (raw) params.raw = 'true';
    const q = new URLSearchParams(params);
    const res = await request<WorkspaceFilePreview>(`/api/v1/workspace/file?${q}`);
    return res.data;
  },

  async saveWorkspaceFile(
    rootPath: string,
    filePath: string,
    content: string,
  ): Promise<WorkspaceFilePreview> {
    const res = await request<WorkspaceFilePreview>('/api/v1/workspace/file', {
      method: 'PUT',
      body: JSON.stringify({ root_path: rootPath, file_path: filePath, content }),
    });
    return res.data;
  },

  async createWorkspaceEntry(
    rootPath: string,
    relativePath: string,
    isDir = false,
    content = '',
  ): Promise<{ name: string; path: string; relative_path: string; is_dir: boolean }> {
    const res = await request<{ name: string; path: string; relative_path: string; is_dir: boolean }>(
      '/api/v1/workspace/entry',
      {
        method: 'POST',
        body: JSON.stringify({
          root_path: rootPath,
          relative_path: relativePath,
          is_dir: isDir,
          content,
        }),
      },
    );
    return res.data;
  },

  async renameWorkspaceEntry(
    rootPath: string,
    oldPath: string,
    newPath: string,
  ): Promise<{ old_path: string; new_path: string; name: string }> {
    const res = await request<{ old_path: string; new_path: string; name: string }>(
      '/api/v1/workspace/entry/rename',
      {
        method: 'POST',
        body: JSON.stringify({
          root_path: rootPath,
          old_path: oldPath,
          new_path: newPath,
        }),
      },
    );
    return res.data;
  },

  async deleteWorkspaceEntry(
    rootPath: string,
    relativePath: string,
  ): Promise<{ deleted: boolean; relative_path: string }> {
    const q = new URLSearchParams({ root_path: rootPath, relative_path: relativePath });
    const res = await request<{ deleted: boolean; relative_path: string }>(
      `/api/v1/workspace/entry?${q}`,
      { method: 'DELETE' },
    );
    return res.data;
  },

  async searchWorkspace(
    rootPath: string,
    query: string,
    caseSensitive = false,
  ): Promise<WorkspaceSearchResult> {
    const res = await request<WorkspaceSearchResult>('/api/v1/workspace/search', {
      method: 'POST',
      body: JSON.stringify({
        root_path: rootPath,
        query,
        case_sensitive: caseSensitive,
      }),
    });
    return res.data;
  },

  async scanLocalDirectory(path: string, projectName?: string): Promise<LocalScanResult> {
    const res = await request<LocalScanResult>('/api/v1/workspace/scan-local', {
      method: 'POST',
      body: JSON.stringify({ path, project_name: projectName || null }),
    });
    return res.data;
  },

  async scanGitRepository(payload: {
    repo_url: string;
    branch?: string;
    access_token?: string;
    project_name?: string;
  }): Promise<LocalScanResult> {
    const res = await request<LocalScanResult>('/api/v1/workspace/scan-git', {
      method: 'POST',
      body: JSON.stringify({
        repo_url: payload.repo_url,
        branch: payload.branch || null,
        access_token: payload.access_token || null,
        project_name: payload.project_name || null,
      }),
    });
    return res.data;
  },

  async instantAudit(filename: string, content: string): Promise<InstantAuditResult> {
    const res = await request<InstantAuditResult>('/api/v1/workspace/instant-audit', {
      method: 'POST',
      body: JSON.stringify({ filename, content }),
    });
    return res.data;
  },

  async applyWorkspacePatch(
    rootPath: string,
    filePath: string,
    lineNumber: number,
    replacement: string,
  ): Promise<WorkspaceFilePreview & { applied_line: number }> {
    const res = await request<WorkspaceFilePreview & { applied_line: number }>(
      '/api/v1/workspace/apply-patch',
      {
        method: 'POST',
        body: JSON.stringify({
          root_path: rootPath,
          file_path: filePath,
          line_number: lineNumber,
          replacement,
        }),
      },
    );
    return res.data;
  },
};
