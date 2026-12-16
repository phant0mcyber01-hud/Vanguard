import React, { useEffect, useState } from 'react';
import { Check, Copy, KeyRound, Plus, Terminal, Trash2 } from 'lucide-react';
import { api } from '../api/client';
import type { CliToken, User } from '../types';

interface SettingsPageProps {
  user: User;
}

export const SettingsPage: React.FC<SettingsPageProps> = ({ user }) => {
  const [tokens, setTokens] = useState<CliToken[]>([]);
  const [tokenName, setTokenName] = useState('');
  const [expiresDays, setExpiresDays] = useState(30);
  const [createdToken, setCreatedToken] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [creating, setCreating] = useState(false);

  const load = async () => {
    const list = await api.listCliTokens();
    setTokens(list);
  };

  useEffect(() => {
    load();
  }, []);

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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight text-zinc-100">Settings</h1>
        <p className="mt-1 text-sm text-zinc-400">
          Manage your account profile and scoped CLI tokens for local scanning.
        </p>
      </div>

      {/* Account Card */}
      <div className="rounded-xl border border-[#222630] bg-[#111318] p-5">
        <h2 className="text-sm font-semibold text-zinc-100">Account</h2>
        <div className="mt-3 grid grid-cols-1 gap-4 text-sm sm:grid-cols-3">
          <div>
            <p className="text-xs text-zinc-500">Email</p>
            <p className="mt-1 font-mono text-xs text-zinc-200">{user.email}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">Display name</p>
            <p className="mt-1 text-xs text-zinc-200">{user.full_name || '—'}</p>
          </div>
          <div>
            <p className="text-xs text-zinc-500">User ID</p>
            <p className="mt-1 font-mono text-xs text-zinc-400">{user.id}</p>
          </div>
        </div>
      </div>

      {/* Scoped CLI Tokens */}
      <div className="rounded-xl border border-[#222630] bg-[#111318] p-5">
        <div className="flex items-center gap-2">
          <KeyRound className="h-4 w-4 text-[#F05032]" />
          <h2 className="text-sm font-semibold text-zinc-100">Scoped CLI Tokens</h2>
        </div>
        <p className="mt-1 text-xs text-zinc-400">
          CLI tokens are hashed with SHA-256 on the server and limited to scanning &amp; reporting scopes.
        </p>

        {createdToken ? (
          <div className="mt-4 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4">
            <p className="text-xs font-medium text-emerald-300">
              Copy your new CLI token now — it will not be shown again:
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
              Token label
            </label>
            <input
              id="cli-token-name"
              type="text"
              required
              value={tokenName}
              onChange={(e) => setTokenName(e.target.value)}
              placeholder="MacBook Pro DevSecOps CLI"
              className="w-full"
            />
          </div>
          <div className="w-36">
            <label htmlFor="cli-token-days" className="mb-1.5 block text-xs text-zinc-400">
              Expires (days)
            </label>
            <input
              id="cli-token-days"
              type="number"
              min={1}
              max={365}
              value={expiresDays}
              onChange={(e) => setExpiresDays(Number(e.target.value))}
              className="w-full tabular-nums"
            />
          </div>
          <button
            type="submit"
            disabled={creating}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-4 py-2 text-xs font-medium text-white hover:bg-[#DC4225] disabled:opacity-40"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>{creating ? 'Issuing...' : 'Generate token'}</span>
          </button>
        </form>

        <div className="mt-5 divide-y divide-[#222630] rounded-lg border border-[#222630] bg-[#0A0B0E]">
          {tokens.length === 0 ? (
            <p className="p-4 text-xs text-zinc-500">No CLI tokens issued yet.</p>
          ) : (
            tokens.map((t) => (
              <div key={t.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-zinc-200">{t.name}</span>
                    <code className="rounded bg-[#111318] px-1.5 py-0.5 font-mono text-[11px] text-zinc-400">
                      {t.token_prefix}...
                    </code>
                    {t.revoked_at ? (
                      <span className="rounded bg-red-500/15 px-1.5 py-0.5 text-[10px] text-red-400">
                        Revoked
                      </span>
                    ) : (
                      <span className="rounded bg-emerald-500/15 px-1.5 py-0.5 text-[10px] text-emerald-400">
                        Active
                      </span>
                    )}
                  </div>
                  <p className="mt-1 font-mono text-[11px] text-zinc-500">
                    Scopes: {t.scopes.join(', ')} &middot; Expires {new Date(t.expires_at).toLocaleDateString()}
                  </p>
                </div>
                {!t.revoked_at ? (
                  <button
                    type="button"
                    onClick={() => handleRevoke(t.id)}
                    className="inline-flex items-center gap-1 rounded border border-red-500/30 px-2.5 py-1 text-red-400 hover:bg-red-500/10"
                  >
                    <Trash2 className="h-3 w-3" />
                    <span>Revoke</span>
                  </button>
                ) : null}
              </div>
            ))
          )}
        </div>
      </div>

      {/* CLI Quickstart */}
      <div className="rounded-xl border border-[#222630] bg-[#111318] p-5">
        <div className="flex items-center gap-2">
          <Terminal className="h-4 w-4 text-[#F05032]" />
          <h2 className="text-sm font-semibold text-zinc-100">CLI Quickstart</h2>
        </div>
        <pre className="mt-3 overflow-x-auto rounded-lg border border-[#222630] bg-[#0A0B0E] p-4 font-mono text-xs leading-relaxed text-zinc-300">
{`# 1. Authenticate local CLI with a scoped token
vanguard login --url http://localhost:8000 --email ${user.email}

# 2. Verify installed local analyzers (Semgrep, Trivy, Gitleaks)
vanguard check-tools

# 3. Scan a local repository (source stays local, secrets masked before upload)
vanguard scan ./my-project

# 4. Inspect scan status and export SARIF 2.1.0 report
vanguard status
vanguard report <scan_id> --format sarif --output vanguard.sarif.json`}
        </pre>
      </div>
    </div>
  );
};
