import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { DigestRow, NightDigest, ReadNight, RunStatus } from './types.js';

type Run = {
  at: string;
  time: number;
  job: string;
  owner: string | null;
  status: RunStatus;
  error?: string;
};

function parseRun(line: string): Run | null {
  let value: unknown;
  try {
    value = JSON.parse(line);
  } catch (error) {
    if (error instanceof SyntaxError) return null;
    throw error;
  }
  if (typeof value !== 'object' || value === null ||
      !('at' in value) || typeof value.at !== 'string' ||
      !('job' in value) || typeof value.job !== 'string' || value.job.trim() === '' ||
      !('owner' in value) || (value.owner !== null && typeof value.owner !== 'string') ||
      !('status' in value) || (value.status !== 'ok' && value.status !== 'retry' && value.status !== 'fail') ||
      ('error' in value && typeof value.error !== 'string')) return null;

  const time = Date.parse(value.at);
  if (!Number.isFinite(time)) return null;
  return {
    at: value.at,
    time,
    job: value.job,
    owner: value.owner,
    status: value.status,
    error: 'error' in value && typeof value.error === 'string' ? value.error : undefined,
  };
}

export const readNight: ReadNight = (runsDir, night) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(night)) return null;
  let text: string;
  try {
    text = readFileSync(join(runsDir, `${night}.jsonl`), 'utf8');
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') return null;
    throw error;
  }

  const digest: NightDigest = { rows: [], counts: { ok: 0, retry: 0, fail: 0 }, badLines: 0 };
  const runs: Run[] = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    const run = parseRun(line);
    if (run) runs.push(run);
    else digest.badLines++;
  }

  const jobs = new Map<string, DigestRow>();
  for (const run of runs.sort((a, b) => a.time - b.time)) {
    digest.counts[run.status]++;
    const previous = jobs.get(run.job);
    jobs.set(run.job, {
      job: run.job,
      owner: run.owner,
      runs: (previous?.runs ?? 0) + 1,
      retries: (previous?.retries ?? 0) + Number(run.status === 'retry'),
      lastStatus: run.status,
      lastError: run.error ?? previous?.lastError ?? null,
      firstAt: previous?.firstAt ?? run.at,
      lastAt: run.at,
    });
  }
  digest.rows = [...jobs.values()].sort((a, b) => a.job.localeCompare(b.job));
  return digest;
};
