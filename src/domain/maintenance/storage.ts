// The room the storage of the device has left: when to warn, and how a
// size is written. Pure; the host says the figures.

export type QuotaLevel = 'ok' | 'warning' | 'critical';

/** Share of the quota from which the user is warned, then warned at every opening. */
export const QUOTA_WARNING = 0.8;
export const QUOTA_CRITICAL = 0.95;

/** The share used, 0 to 1; 0 when the device gives no quota. */
export function quotaShare(used: number, quota: number): number {
  if (!(quota > 0) || !(used > 0)) return 0;
  return Math.min(1, used / quota);
}

export function quotaLevel(used: number, quota: number): QuotaLevel {
  const share = quotaShare(used, quota);
  if (share >= QUOTA_CRITICAL) return 'critical';
  return share >= QUOTA_WARNING ? 'warning' : 'ok';
}

/**
 * Whether the warning is to be said now: a critical level always, a warning
 * once per level reached (`told` is the level said last on this device).
 */
export function quotaToTell(level: QuotaLevel, told: string | null): boolean {
  if (level === 'critical') return true;
  return level === 'warning' && told !== 'warning' && told !== 'critical';
}

const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'] as const;

/** "512 B", "1.5 KB", "12 MB": one decimal under ten, none above; the decimal sign is the user's. */
export function formatBytes(bytes: number, decimal = '.'): string {
  let value = Number.isFinite(bytes) && bytes > 0 ? bytes : 0;
  let unit = 0;
  while (value >= 1024 && unit < UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  const text = unit === 0 || value >= 10 ? String(Math.round(value)) : (Math.round(value * 10) / 10).toFixed(1).replace(/\.0$/, '');
  return `${text.replace('.', decimal)} ${UNITS[unit]}`;
}
