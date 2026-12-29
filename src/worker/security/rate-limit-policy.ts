/**
 * Tonalis Press — Login Rate-Limit Introspection & Exponential Backoff Policy
 * Aggregates lockout health without ever exposing IP addresses or raw hashes.
 */

export const RATE_LIMIT_POLICY = {
  freeAttemptsBeforeLockout: 3,
  baseLockoutSeconds: 15,
  maxLockoutSeconds: 1800,
  windowResetSeconds: 3600,
  defaultStaleDays: 7,
} as const;

export interface RateLimitStats {
  activeLockouts: number;
  trackedRecords: number;
  staleRecords: number;
  maxRetryAfterSec: number;
  totalFailedAttempts: number;
}

export interface BackoffScheduleResult {
  failedCount: number;
  locked: boolean;
  lockoutSeconds: number;
  nextFailureLockoutSeconds: number;
  remainingAttemptsBeforeLock: number;
  message: string;
}

export interface ClearExpiredLockoutsResult {
  removedCount: number;
}

/**
 * Formats a lockout duration in seconds into clear plain-Chinese copy.
 */
export function formatLockoutDuration(seconds: number): string {
  const safeSec = Math.max(0, Math.ceil(seconds));
  if (safeSec < 60) {
    return `${safeSec} 秒`;
  }
  const minutes = Math.floor(safeSec / 60);
  const remSec = safeSec % 60;
  if (remSec === 0) {
    return `${minutes} 分钟`;
  }
  return `${minutes} 分 ${remSec} 秒`;
}

/**
 * Computes exponential backoff duration and plain-Chinese guidance for a given failed login count.
 * Matches the worker policy: 15s -> 30s -> 60s -> 120s ... up to 1800s starting on the 3rd failure.
 */
export function computeBackoffSchedule(failedCount: number): BackoffScheduleResult {
  const count = Math.max(0, Math.floor(Number.isFinite(failedCount) ? failedCount : 0));
  const threshold = RATE_LIMIT_POLICY.freeAttemptsBeforeLockout;

  const calcLockout = (attemptNumber: number): number => {
    if (attemptNumber < threshold) return 0;
    const exponent = Math.min(20, attemptNumber - threshold);
    return Math.min(
      RATE_LIMIT_POLICY.maxLockoutSeconds,
      RATE_LIMIT_POLICY.baseLockoutSeconds * Math.pow(2, exponent),
    );
  };

  const lockoutSeconds = calcLockout(count);
  const nextFailureLockoutSeconds = calcLockout(count + 1);
  const locked = lockoutSeconds > 0;
  const remainingAttemptsBeforeLock = locked ? 0 : Math.max(0, threshold - count);

  let message: string;
  if (locked) {
    message = `连续登录失败次数过多，已触发临时冷却保护，请在 ${formatLockoutDuration(lockoutSeconds)} 后重试。`;
  } else if (remainingAttemptsBeforeLock === 1) {
    message = `密码校验未通过，若再次输错将临时锁定 ${formatLockoutDuration(nextFailureLockoutSeconds)}，请确认密码后再试。`;
  } else {
    message = `密码校验未通过，连续失败 ${threshold} 次将自动触发临时登录冷却保护。`;
  }

  return {
    failedCount: count,
    locked,
    lockoutSeconds,
    nextFailureLockoutSeconds,
    remainingAttemptsBeforeLock,
    message,
  };
}

/**
 * Queries aggregate login rate-limit statistics from `login_attempts`.
 * Returns counts only — NEVER selects or exposes IP addresses or IP hashes.
 */
export async function getRateLimitStats(
  db: D1Database,
  staleDays = RATE_LIMIT_POLICY.defaultStaleDays,
): Promise<RateLimitStats> {
  const nowSec = Math.floor(Date.now() / 1000);
  const clampedDays = Math.max(1, Math.min(365, Math.floor(staleDays)));
  const staleCutoffSec = nowSec - clampedDays * 86400;

  try {
    const row = await db
      .prepare(
        `SELECT
           COUNT(*) AS tracked_records,
           COALESCE(SUM(CASE WHEN locked_until > ? THEN 1 ELSE 0 END), 0) AS active_lockouts,
           COALESCE(SUM(CASE WHEN updated_at < ? AND locked_until <= ? THEN 1 ELSE 0 END), 0) AS stale_records,
           COALESCE(MAX(CASE WHEN locked_until > ? THEN locked_until - ? ELSE 0 END), 0) AS max_retry_after,
           COALESCE(SUM(failed_count), 0) AS total_failed
         FROM login_attempts`,
      )
      .bind(nowSec, staleCutoffSec, nowSec, nowSec, nowSec)
      .first<{
        tracked_records: number;
        active_lockouts: number;
        stale_records: number;
        max_retry_after: number;
        total_failed: number;
      }>();

    return {
      activeLockouts: Number(row?.active_lockouts ?? 0),
      trackedRecords: Number(row?.tracked_records ?? 0),
      staleRecords: Number(row?.stale_records ?? 0),
      maxRetryAfterSec: Math.max(0, Number(row?.max_retry_after ?? 0)),
      totalFailedAttempts: Number(row?.total_failed ?? 0),
    };
  } catch {
    return {
      activeLockouts: 0,
      trackedRecords: 0,
      staleRecords: 0,
      maxRetryAfterSec: 0,
      totalFailedAttempts: 0,
    };
  }
}

/**
 * Cleans up expired, stale lockout records older than `maxAgeDays` (default 7 days).
 * Active lockouts (`locked_until > now`) are strictly preserved.
 */
export async function clearExpiredLockouts(
  db: D1Database,
  maxAgeDays: number = RATE_LIMIT_POLICY.defaultStaleDays,
): Promise<ClearExpiredLockoutsResult> {
  const nowSec = Math.floor(Date.now() / 1000);
  const clampedDays = Math.max(1, Math.min(365, Math.floor(maxAgeDays)));
  const cutoffSec = nowSec - clampedDays * 86400;

  try {
    const res = await db
      .prepare("DELETE FROM login_attempts WHERE updated_at < ? AND locked_until <= ?")
      .bind(cutoffSec, nowSec)
      .run();
    return { removedCount: Number(res.meta?.changes ?? 0) };
  } catch {
    return { removedCount: 0 };
  }
}
