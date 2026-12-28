import { PgBoss } from 'pg-boss';
import { getPoolConfig, isDbConfigured } from '../db/index.ts';
import { cleanupExpiredSessions } from './authStore.ts';
import { pruneOldNotifications, retryFailedNotifications } from './notificationService.ts';
import {
  runBirthdayReminderScan,
  runCheckinReminderScan,
  runFestivalReminderScan,
  runImportantDateReminderScan,
  syncFestivalsToDb,
} from './reminders.ts';

export const JOB_NAMES = {
  BIRTHDAY_SCAN: 'navpal-birthday-scan',
  FESTIVAL_SYNC: 'navpal-festival-sync',
  FESTIVAL_REMINDERS: 'navpal-festival-reminders',
  IMPORTANT_DATE_SCAN: 'navpal-important-date-scan',
  CHECKIN_REMINDERS: 'navpal-checkin-reminders',
  PUSH_RETRY: 'navpal-push-retry',
  SESSION_CLEANUP: 'navpal-session-cleanup',
  NOTIFICATION_RETENTION: 'navpal-notification-retention',
} as const;

export type JobName = (typeof JOB_NAMES)[keyof typeof JOB_NAMES];

let boss: PgBoss | null = null;
let startedAt: string | null = null;

async function executeJob(name: JobName) {
  switch (name) {
    case JOB_NAMES.BIRTHDAY_SCAN:
      return await runBirthdayReminderScan();
    case JOB_NAMES.FESTIVAL_SYNC:
      return await syncFestivalsToDb({ forceRefresh: false });
    case JOB_NAMES.FESTIVAL_REMINDERS:
      return await runFestivalReminderScan();
    case JOB_NAMES.IMPORTANT_DATE_SCAN:
      return await runImportantDateReminderScan();
    case JOB_NAMES.CHECKIN_REMINDERS:
      return await runCheckinReminderScan();
    case JOB_NAMES.PUSH_RETRY:
      return await retryFailedNotifications(3);
    case JOB_NAMES.SESSION_CLEANUP:
      return await cleanupExpiredSessions();
    case JOB_NAMES.NOTIFICATION_RETENTION:
      return { pruned: await pruneOldNotifications() };
  }
}

export async function startScheduler(): Promise<{ enabled: boolean; reason?: string }> {
  if (process.env['VERCEL']) {
    return { enabled: false, reason: 'Serverless runtime: jobs are driven by Vercel Cron (/api/cron/all).' };
  }
  if (process.env['SCHEDULER_ENABLED'] === 'false') {
    return { enabled: false, reason: 'SCHEDULER_ENABLED=false' };
  }
  if (!isDbConfigured) {
    return { enabled: false, reason: 'PostgreSQL is not configured (SQL_HOST, SQL_DB_NAME, SQL_USER).' };
  }

  const poolCfg = getPoolConfig();
  if (!poolCfg) {
    return { enabled: false, reason: 'Invalid PostgreSQL pool configuration.' };
  }

  try {
    boss = new PgBoss({
      host: poolCfg.host,
      port: poolCfg.port,
      user: poolCfg.user,
      password: poolCfg.password,
      database: poolCfg.database,
      ssl: poolCfg.ssl,
      max: 3,
    });

    boss.on('error', (err) => {
      console.error('[NavPal scheduler] pg-boss error:', err);
    });

    await boss.start();

    const queues: Array<{ name: JobName; cron: string }> = [
      // Daily morning scans in Asia/Kolkata
      { name: JOB_NAMES.BIRTHDAY_SCAN, cron: '0 8 * * *' },
      { name: JOB_NAMES.FESTIVAL_SYNC, cron: '15 3 * * *' },
      { name: JOB_NAMES.FESTIVAL_REMINDERS, cron: '30 8 * * *' },
      { name: JOB_NAMES.IMPORTANT_DATE_SCAN, cron: '45 8 * * *' },
      { name: JOB_NAMES.CHECKIN_REMINDERS, cron: '0 10 * * *' },
      // Every 15 minutes retry failed FCM deliveries with backoff
      { name: JOB_NAMES.PUSH_RETRY, cron: '*/15 * * * *' },
      // Nightly session & retention hygiene
      { name: JOB_NAMES.SESSION_CLEANUP, cron: '0 2 * * *' },
      { name: JOB_NAMES.NOTIFICATION_RETENTION, cron: '30 2 * * 0' },
    ];

    for (const q of queues) {
      await boss.createQueue(q.name);
      await boss.work(q.name, async () => {
        const result = await executeJob(q.name);
        console.log(`[NavPal scheduler] Completed ${q.name}:`, JSON.stringify(result));
      });
      await boss.schedule(q.name, q.cron, {}, { tz: 'Asia/Kolkata' });
    }

    startedAt = new Date().toISOString();
    console.log('[NavPal scheduler] pg-boss started with 8 persistent Asia/Kolkata schedules.');
    return { enabled: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unable to start pg-boss';
    console.error('[NavPal scheduler] Failed to start:', message);
    boss = null;
    return { enabled: false, reason: message };
  }
}

export async function stopScheduler(): Promise<void> {
  if (!boss) return;
  try {
    await boss.stop({ graceful: true });
    console.log('[NavPal scheduler] pg-boss stopped gracefully.');
  } catch (err) {
    console.error('[NavPal scheduler] Error during shutdown:', err);
  } finally {
    boss = null;
    startedAt = null;
  }
}

export function getSchedulerStatus() {
  return {
    running: Boolean(boss),
    backend: isDbConfigured ? 'pg-boss (postgresql)' : 'unavailable',
    startedAt,
    timezone: 'Asia/Kolkata',
    jobs: Object.values(JOB_NAMES),
  };
}

/**
 * Safely triggers a single maintenance/reminder job on demand (idempotent).
 */
export async function triggerJobNow(jobName: JobName) {
  const result = await executeJob(jobName);
  return { jobName, completedAt: new Date().toISOString(), result };
}
