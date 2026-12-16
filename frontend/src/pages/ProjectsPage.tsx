import React, { useEffect, useState } from 'react';
import { FolderGit2, GitBranch, Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { api, ApiError } from '../api/client';
import type { Project } from '../types';
import { Modal } from '../components/Modal';
import { ScanStatusBadge } from '../components/StatusBadge';

interface ProjectsPageProps {
  onSelectProject: (projectId: string) => void;
}

export const ProjectsPage: React.FC<ProjectsPageProps> = ({ onSelectProject }) => {
  const [projects, setProjects] = useState<Project[]>([]);
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Project | null>(null);
  const [name, setName] = useState('');
  const [repoName, setRepoName] = useState('');
  const [branch, setBranch] = useState('main');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const load = async (q?: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await api.listProjects(q);
      setProjects(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setRepoName('');
    setBranch('main');
    setDescription('');
    setModalOpen(true);
  };

  const openEdit = (p: Project, e: React.MouseEvent) => {
    e.stopPropagation();
    setEditing(p);
    setName(p.name);
    setRepoName(p.repository_name);
    setBranch(p.branch || '');
    setDescription(p.description);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (editing) {
        await api.updateProject(editing.id, {
          name,
          repository_name: repoName,
          branch: branch || undefined,
          description,
        });
      } else {
        await api.createProject({
          name,
          repository_name: repoName || name,
          branch: branch || undefined,
          description,
        });
      }
      setModalOpen(false);
      await load(search);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Failed to save project');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async (p: Project, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!window.confirm(`Delete project "${p.name}" and all its scans & findings?`)) return;
    try {
      await api.deleteProject(p.id);
      await load(search);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete project');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Projects</h1>
          <p className="mt-1 text-sm text-zinc-400">
            Repositories registered for local CLI security scanning and historical tracking.
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-2 rounded-lg bg-[#F05032] px-4 py-2 text-xs font-medium text-white transition hover:bg-[#DC4225]"
        >
          <Plus className="h-4 w-4" />
          <span>New project</span>
        </button>
      </div>

      <div className="flex items-center gap-3">
        <div className="relative w-full max-w-sm">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              load(e.target.value);
            }}
            placeholder="Filter projects by name or repository..."
            className="w-full pl-10 pr-3 py-2 text-sm placeholder:text-zinc-500"
          />
        </div>
      </div>

      {error ? (
        <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3.5 text-xs text-red-300">
          {error}
        </div>
      ) : null}

      {loading ? (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-44 animate-pulse rounded-xl border border-[#222630] bg-[#111318]" />
          ))}
        </div>
      ) : projects.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#222630] bg-[#111318] px-6 py-16 text-center">
          <FolderGit2 className="h-9 w-9 text-zinc-600" />
          <h2 className="mt-3 text-base font-medium text-zinc-200">No projects yet</h2>
          <p className="mt-1 max-w-sm text-xs text-zinc-500">
            Create your first project to organize scan histories, compare commits, and export SARIF reports.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#F05032] px-4 py-2 text-xs font-medium text-white hover:bg-[#DC4225]"
          >
            <Plus className="h-4 w-4" />
            <span>Create project</span>
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {projects.map((p) => (
            <div
              key={p.id}
              onClick={() => onSelectProject(p.id)}
              className="group cursor-pointer rounded-xl border border-[#222630] bg-[#111318] p-5 transition hover:border-zinc-600 hover:bg-[#161921]"
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h2 className="truncate text-base font-semibold text-zinc-100 group-hover:text-white">
                    {p.name}
                  </h2>
                  <p className="mt-0.5 truncate font-mono text-xs text-zinc-400">
                    {p.repository_name}
                  </p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => openEdit(p, e)}
                    aria-label={`Edit ${p.name}`}
                    className="rounded-md p-1.5 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={(e) => handleDelete(p, e)}
                    aria-label={`Delete ${p.name}`}
                    className="rounded-md p-1.5 text-zinc-500 hover:bg-red-500/15 hover:text-red-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <p className="mt-2.5 line-clamp-2 min-h-[2.25rem] text-xs text-zinc-400">
                {p.description || 'No description provided.'}
              </p>

              <div className="mt-4 flex flex-wrap items-center gap-2 text-xs">
                {p.branch ? (
                  <span className="inline-flex items-center gap-1 rounded border border-[#222630] bg-[#0A0B0E] px-2 py-0.5 font-mono text-[11px] text-zinc-300">
                    <GitBranch className="h-3 w-3 text-zinc-500" />
                    {p.branch}
                  </span>
                ) : null}
                {p.commit_hash ? (
                  <span className="rounded border border-[#222630] bg-[#0A0B0E] px-2 py-0.5 font-mono text-[11px] text-zinc-400">
                    {p.commit_hash.slice(0, 8)}
                  </span>
                ) : null}
                {p.last_scan_status ? <ScanStatusBadge status={p.last_scan_status} /> : null}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[#222630] pt-3 text-xs">
                <div className="flex items-center gap-3 font-mono tabular-nums">
                  <span className="text-red-400">{p.critical_count} Crit</span>
                  <span className="text-orange-400">{p.high_count} High</span>
                  <span className="text-zinc-400">{p.open_findings_count} Open</span>
                </div>
                <span className="text-zinc-500 tabular-nums">{p.scans_count} scans</span>
              </div>
            </div>
          ))}
        </div>
      )}

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit project' : 'Create project'}
        subtitle="Register a repository to track local CLI scans and findings."
      >
        <form onSubmit={handleSave} className="space-y-4">
          <div>
            <label htmlFor="proj-name" className="mb-1.5 block text-xs font-medium text-zinc-300">
              Project name
            </label>
            <input
              id="proj-name"
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="payments-backend"
              className="w-full"
            />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label htmlFor="proj-repo" className="mb-1.5 block text-xs font-medium text-zinc-300">
                Repository name
              </label>
              <input
                id="proj-repo"
                type="text"
                required
                value={repoName}
                onChange={(e) => setRepoName(e.target.value)}
                placeholder="org/payments-backend"
                className="w-full font-mono text-xs"
              />
            </div>
            <div>
              <label htmlFor="proj-branch" className="mb-1.5 block text-xs font-medium text-zinc-300">
                Default branch
              </label>
              <input
                id="proj-branch"
                type="text"
                value={branch}
                onChange={(e) => setBranch(e.target.value)}
                placeholder="main"
                className="w-full font-mono text-xs"
              />
            </div>
          </div>
          <div>
            <label htmlFor="proj-desc" className="mb-1.5 block text-xs font-medium text-zinc-300">
              Description
            </label>
            <textarea
              id="proj-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Core payment processing API and worker services"
              className="w-full"
            />
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-lg border border-[#222630] bg-[#0A0B0E] px-4 py-2 text-xs font-medium text-zinc-300 hover:bg-[#161921]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="rounded-lg bg-[#F05032] px-4 py-2 text-xs font-medium text-white hover:bg-[#DC4225] disabled:opacity-50"
            >
              {submitting ? 'Saving...' : editing ? 'Save changes' : 'Create project'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};
