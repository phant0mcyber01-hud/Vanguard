import { api } from '../api/client';
import type { Lang } from '../i18n/translations';
import type { Scan } from '../types';

export interface ScanScoreSummary {
  score: number;
  grade: 'A' | 'B' | 'C' | 'D' | 'F';
  crit: number;
  high: number;
  med: number;
  low: number;
  total: number;
  shortVerdict: string;
  verdictTitle: string;
  verdictBody: string;
  badgeClass: string;
}

export function formatProjectLabel(name?: string | null): string {
  if (!name) return 'Project';
  // Clean cloned directory slugs like "github.com__owner__repo" -> "owner/repo"
  const parts = name.split('__');
  if (parts.length >= 3 && parts[0].includes('.')) {
    return `${parts[1]}/${parts.slice(2).join('_')}`;
  }
  return name;
}

export function parseFindingDetails(description?: string | null): {
  summary: string;
  attackScenario: string | null;
  owasp: string | null;
} {
  const raw = (description || '').trim();
  if (!raw) return { summary: '', attackScenario: null, owasp: null };

  const owaspMatch = raw.match(/\b(A\d{2}:\d{4}\s*[-–—]?\s*[^\n|\]]+|OWASP\s+A\d{2}[^\n|\]]*)/i);
  const owasp = owaspMatch ? owaspMatch[1].trim() : null;

  const scenarioIdx = raw.search(/Сценарий атаки:|Attack scenario:/i);
  if (scenarioIdx >= 0) {
    const before = raw.slice(0, scenarioIdx).trim();
    const after = raw
      .slice(scenarioIdx)
      .replace(/^(Сценарий атаки:|Attack scenario:)\s*/i, '')
      .trim();
    return { summary: before, attackScenario: after || null, owasp };
  }

  return { summary: raw, attackScenario: null, owasp };
}

export function computeScanScore(scan: Scan, lang: Lang = 'ru'): ScanScoreSummary {
  const crit = scan.severity_counts.CRITICAL ?? 0;
  const high = scan.severity_counts.HIGH ?? 0;
  const med = scan.severity_counts.MEDIUM ?? 0;
  const low = (scan.severity_counts.LOW ?? 0) + (scan.severity_counts.INFO ?? 0);
  const total = scan.total_findings ?? crit + high + med + low;

  const score = total > 0 ? Math.max(5, 100 - crit * 18 - high * 8 - med * 3 - low) : 100;
  const grade: 'A' | 'B' | 'C' | 'D' | 'F' =
    score >= 90 ? 'A' : score >= 75 ? 'B' : score >= 55 ? 'C' : score >= 35 ? 'D' : 'F';

  let shortVerdict = '';
  let verdictTitle = '';
  let verdictBody = '';
  let badgeClass = 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300';

  if (crit > 0) {
    shortVerdict = lang === 'ru' ? 'Критические угрозы' : 'Critical risks';
    verdictTitle =
      lang === 'ru'
        ? 'Требуется срочное устранение критических угроз'
        : 'Immediate remediation of critical risks required';
    verdictBody =
      lang === 'ru'
        ? `Найдено критических проблем: ${crit}, высоких: ${high}. Перед публикацией или деплоем закройте инъекции, опасное выполнение команд и отзовите найденные секреты.`
        : `Detected ${crit} critical and ${high} high-severity issues. Remediate injections and rotate exposed secrets prior to release.`;
    badgeClass = 'border-red-500/35 bg-red-500/15 text-red-300';
  } else if (high > 0) {
    shortVerdict = lang === 'ru' ? 'Есть высокие риски' : 'High risks found';
    verdictTitle =
      lang === 'ru'
        ? 'Обнаружены риски высокого приоритета'
        : 'High-priority vulnerabilities detected';
    verdictBody =
      lang === 'ru'
        ? `Критических блокеров нет, но найдено ${high} проблем высокого уровня. Рекомендуется закрыть их в ближайшем обновлении.`
        : `No critical blockers, but ${high} high-severity findings should be addressed soon.`;
    badgeClass = 'border-orange-500/35 bg-orange-500/15 text-orange-300';
  } else if (total > 0) {
    shortVerdict = lang === 'ru' ? 'Умеренные замечания' : 'Moderate warnings';
    verdictTitle =
      lang === 'ru'
        ? 'Умеренный риск — критических уязвимостей нет'
        : 'Moderate risk — no critical or high vulnerabilities';
    verdictBody =
      lang === 'ru'
        ? 'В проекте есть только замечания среднего и низкого уровня (конфигурация и харденинг).'
        : 'Only medium and low hardening recommendations were identified.';
    badgeClass = 'border-amber-500/30 bg-amber-500/10 text-amber-300';
  } else {
    shortVerdict = lang === 'ru' ? 'Угроз не найдено' : 'Clean audit';
    verdictTitle =
      lang === 'ru' ? 'Проект успешно прошёл проверку' : 'Audit passed cleanly';
    verdictBody =
      lang === 'ru'
        ? 'В проверенных файлах уязвимостей, опасных пакетов и утечек ключей не обнаружено.'
        : 'No vulnerabilities, vulnerable packages, or leaked credentials detected.';
  }

  return {
    score,
    grade,
    crit,
    high,
    med,
    low,
    total,
    shortVerdict,
    verdictTitle,
    verdictBody,
    badgeClass,
  };
}

export async function downloadScanReport(
  scan: Pick<Scan, 'id' | 'project_name'>,
  format: 'html' | 'sarif' | 'json',
  lang: Lang = 'ru',
): Promise<string | null> {
  const res = await api.exportReport(scan.id, format);
  const isHtml = format === 'html';
  const text = isHtml
    ? String((res.content as { html?: string })?.html || '')
    : JSON.stringify(res.content, null, 2);

  const ext = format === 'sarif' ? 'sarif.json' : format === 'html' ? 'html' : 'json';
  const projSlug = formatProjectLabel(scan.project_name)
    .replace(/[^a-zA-Z0-9_-]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .toLowerCase() || 'project';
  const defaultName = `vanguard-report-${projSlug}-${scan.id.slice(0, 8)}.${ext}`;

  if (window.vanguardDesktop?.isDesktop) {
    const savedPath = await window.vanguardDesktop.saveReport(defaultName, text);
    if (savedPath) {
      return lang === 'ru' ? `Отчёт сохранён: ${savedPath}` : `Saved: ${savedPath}`;
    }
    return null;
  }

  const blob = new Blob([text], {
    type: isHtml ? 'text/html;charset=utf-8' : 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = defaultName;
  a.click();
  URL.revokeObjectURL(url);
  return lang === 'ru' ? `Файл скачан: ${defaultName}` : `Downloaded: ${defaultName}`;
}
