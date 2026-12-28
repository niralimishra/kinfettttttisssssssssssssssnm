import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { JOB_NAMES, triggerJobNow, type JobName } from './scheduler.ts';

/**
 * Vercel Cron entrypoint (replaces the in-process pg-boss scheduler on serverless).
 * Vercel sends `Authorization: Bearer $CRON_SECRET` on cron invocations.
 * Jobs are idempotent, so repeated or overlapping runs are safe.
 */
export const cronRouter = Router();

function secretMatches(req: Request): boolean {
  const secret = process.env['CRON_SECRET'];
  if (!secret) return false; // fail closed when not configured
  const provided = req.headers.authorization ?? '';
  const expected = `Bearer ${secret}`;
  const a = Buffer.from(provided);
  const b = Buffer.from(expected);
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

const ALL_JOBS = Object.values(JOB_NAMES) as JobName[];

cronRouter.get('/cron/:job', async (req: Request, res: Response) => {
  if (!secretMatches(req)) {
    res.status(401).json({ error: 'Unauthorized' });
    return;
  }
  const requested = String(req.params['job']);
  const jobs = requested === 'all' ? ALL_JOBS : ALL_JOBS.filter((j) => j === requested);
  if (jobs.length === 0) {
    res.status(404).json({ error: 'Unknown job', allowedJobs: ['all', ...ALL_JOBS] });
    return;
  }
  const results: Record<string, unknown> = {};
  for (const job of jobs) {
    try {
      results[job] = await triggerJobNow(job);
    } catch (err) {
      console.error(`[cron] ${job} failed:`, err);
      results[job] = { error: err instanceof Error ? err.message : 'failed' };
    }
  }
  res.json({ ran: jobs, results });
});
