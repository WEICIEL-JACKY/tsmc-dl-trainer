import { sourceLabel } from '../data/constants';
import type { SourceType } from '../types';

export function cx(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}

export function SourceBadge({ source }: { source: SourceType }) {
  return (
    <span data-testid="source-badge" data-source={source} className={cx('badge', `badge-${source}`)}>
      {sourceLabel(source)}
    </span>
  );
}

export function Disclaimer({ className = '' }: { className?: string }) {
  return (
    <p data-testid="disclaimer" className={cx('disclaimer', className)}>
      本系統為個人應徵練習與學習追蹤工具，非台積電官方網站或官方測驗。
    </p>
  );
}

export function Mark({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="9" fill="#0d9488" />
      <path d="M8 17.2 13.2 22 24 10.5" fill="none" stroke="#f8fafc" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}
