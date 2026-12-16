import React, { useState } from 'react';
import { Lock, Mail, User as UserIcon } from 'lucide-react';
import { api, ApiError, setStoredToken } from '../api/client';
import type { User } from '../types';
import { VanguardLogo } from '../components/VanguardLogo';

interface AuthPageProps {
  onAuthenticated: (user: User) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({ onAuthenticated }) => {
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const resp =
        mode === 'login'
          ? await api.login(email, password)
          : await api.register(email, password, fullName);
      setStoredToken(resp.access_token);
      onAuthenticated(resp.user);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Authentication failed. Check server connection.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-[100dvh] flex-col items-center justify-center bg-[#0A0B0E] px-4 py-10">
      <div className="w-full max-w-md">
        <div className="mb-8 flex flex-col items-center text-center">
          <VanguardLogo className="h-11 w-auto" variant="dark" />
          <p className="mt-3 text-sm text-zinc-400">
            Automated DevSecOps security auditing &amp; findings management
          </p>
        </div>

        <div className="rounded-xl border border-[#222630] bg-[#111318] p-6 shadow-2xl">
          <div className="mb-5 grid grid-cols-2 rounded-lg border border-[#222630] bg-[#0A0B0E] p-1">
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError(null);
              }}
              className={`rounded-md py-2 text-xs font-medium transition ${
                mode === 'login' ? 'bg-[#161921] text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Sign in
            </button>
            <button
              type="button"
              onClick={() => {
                setMode('register');
                setError(null);
              }}
              className={`rounded-md py-2 text-xs font-medium transition ${
                mode === 'register' ? 'bg-[#161921] text-white' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              Create account
            </button>
          </div>

          {error ? (
            <div className="mb-4 rounded-lg border border-red-500/30 bg-red-500/10 px-3.5 py-2.5 text-xs text-red-300">
              {error}
            </div>
          ) : null}

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' ? (
              <div>
                <label htmlFor="auth-name" className="mb-1.5 block text-xs font-medium text-zinc-300">
                  Full name
                </label>
                <div className="relative">
                  <UserIcon
                    className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                    aria-hidden="true"
                  />
                  <input
                    id="auth-name"
                    type="text"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    placeholder="Alex Security"
                    autoComplete="name"
                    className="w-full pl-10 pr-3 py-2.5"
                  />
                </div>
              </div>
            ) : null}

            <div>
              <label htmlFor="auth-email" className="mb-1.5 block text-xs font-medium text-zinc-300">
                Email address
              </label>
              <div className="relative">
                <Mail
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                  aria-hidden="true"
                />
                <input
                  id="auth-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="engineer@company.io"
                  autoComplete="username"
                  inputMode="email"
                  autoCapitalize="none"
                  autoCorrect="off"
                  className="w-full pl-10 pr-3 py-2.5"
                />
              </div>
            </div>

            <div>
              <label htmlFor="auth-password" className="mb-1.5 block text-xs font-medium text-zinc-300">
                Password
              </label>
              <div className="relative">
                <Lock
                  className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500"
                  aria-hidden="true"
                />
                <input
                  id="auth-password"
                  type="password"
                  required
                  minLength={mode === 'register' ? 8 : 1}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  className="w-full pl-10 pr-3 py-2.5"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={loading}
              className="w-full rounded-lg bg-[#F05032] py-2.5 text-sm font-medium text-white transition hover:bg-[#DC4225] disabled:opacity-50"
            >
              {loading
                ? 'Authenticating...'
                : mode === 'login'
                  ? 'Sign in to console'
                  : 'Create Vanguard account'}
            </button>
          </form>

          <div className="mt-5 border-t border-[#222630] pt-4 text-center text-xs text-zinc-500">
            Source code stays on your machine. Only masked, normalized findings are transmitted.
          </div>
        </div>
      </div>
    </div>
  );
};
