import React from 'react';
import { ArrowDownToLine, RefreshCw, Sparkles, X } from 'lucide-react';
import type { DesktopUpdateState } from '../types';
import type { Lang } from '../i18n/translations';

interface UpdateBannerProps {
  update: DesktopUpdateState | null;
  lang: Lang;
  dismissed: boolean;
  onDismiss: () => void;
  onInstall: () => void;
}

export const UpdateBanner: React.FC<UpdateBannerProps> = ({
  update,
  lang,
  dismissed,
  onDismiss,
  onInstall,
}) => {
  if (!update) return null;
  const active =
    update.status === 'available' ||
    update.status === 'downloading' ||
    update.status === 'downloaded' ||
    update.status === 'installing';

  if (!active || (dismissed && update.status === 'available')) return null;

  const sizeMb =
    update.assetSize > 0 ? `${(update.assetSize / (1024 * 1024)).toFixed(1)} MB` : null;

  return (
    <div
      role="status"
      className="fixed bottom-9 right-4 z-50 w-[360px] max-w-[calc(100vw-2rem)] rounded-xl border border-[#F05032]/45 bg-[#12151E] p-4 shadow-2xl shadow-black/70"
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#F05032]/15 text-[#F05032]">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <p className="text-xs font-semibold text-zinc-100">
              {update.status === 'installing'
                ? lang === 'ru'
                  ? `Установка v${update.latestVersion} и перезапуск…`
                  : `Installing v${update.latestVersion} & restarting…`
                : update.status === 'downloading'
                  ? lang === 'ru'
                    ? `Загрузка обновления v${update.latestVersion}…`
                    : `Downloading v${update.latestVersion}…`
                  : update.status === 'downloaded'
                    ? lang === 'ru'
                      ? `Обновление v${update.latestVersion} готово`
                      : `Update v${update.latestVersion} ready`
                    : lang === 'ru'
                      ? `Доступно обновление v${update.latestVersion}`
                      : `Update v${update.latestVersion} available`}
            </p>
            <p className="font-mono text-[10px] text-zinc-400">
              v{update.currentVersion} → v{update.latestVersion}
              {sizeMb ? ` · ${sizeMb}` : ''}
            </p>
          </div>
        </div>

        {update.status !== 'downloading' && update.status !== 'installing' ? (
          <button
            type="button"
            onClick={onDismiss}
            aria-label={lang === 'ru' ? 'Скрыть уведомление' : 'Dismiss'}
            className="rounded p-1 text-zinc-500 hover:bg-[#1B202D] hover:text-zinc-200"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : null}
      </div>

      {update.releaseNotes && update.status === 'available' ? (
        <p className="mt-2.5 line-clamp-3 whitespace-pre-line rounded-lg border border-[#1E222D] bg-[#0B0D12] px-2.5 py-2 text-[11px] leading-relaxed text-zinc-300">
          {update.releaseNotes}
        </p>
      ) : null}

      {update.status === 'downloading' || update.status === 'installing' ? (
        <div className="mt-3 space-y-1.5">
          <div className="h-1.5 overflow-hidden rounded-full bg-[#1C212E]">
            <div
              className={`h-full rounded-full bg-[#F05032] transition-all duration-200 ${
                update.status === 'installing' ? 'animate-pulse' : ''
              }`}
              style={{ width: `${Math.max(update.progress, 4)}%` }}
            />
          </div>
          <div className="flex items-center justify-between font-mono text-[10px] text-zinc-400 tabular-nums">
            <span>
              {update.status === 'installing'
                ? lang === 'ru'
                  ? 'Фоновая установка без мастера…'
                  : 'Silent background install…'
                : update.assetName || 'installer'}
            </span>
            <span>{update.progress}%</span>
          </div>
        </div>
      ) : (
        <div className="mt-3 flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onDismiss}
            className="rounded-lg border border-[#232836] px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:bg-[#1A1E2A]"
          >
            {lang === 'ru' ? 'Позже' : 'Later'}
          </button>
          <button
            type="button"
            onClick={onInstall}
            className="inline-flex items-center gap-1.5 rounded-lg bg-[#F05032] px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-[#DC4225]"
          >
            {update.status === 'downloaded' ? (
              <RefreshCw className="h-3.5 w-3.5" />
            ) : (
              <ArrowDownToLine className="h-3.5 w-3.5" />
            )}
            <span>
              {update.status === 'downloaded'
                ? lang === 'ru'
                  ? 'Установить и перезапустить'
                  : 'Install & Restart'
                : lang === 'ru'
                  ? 'Обновить сейчас'
                  : 'Update Now'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};
