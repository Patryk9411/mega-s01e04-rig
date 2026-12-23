import { randomUUID } from 'node:crypto';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { createApp } from '../src/app.js';
import type { NightDigest } from '../src/digest/types.js';

const night = '2026-10-28';
const at = '2026-10-28T23:00:02+01:00';
const owner = 'lane-07';

describe('digest routes', () => {
  let runsDir: string;

  beforeEach(() => {
    runsDir = `.digest-test-runs-${randomUUID()}`;
    mkdirSync(runsDir);
  });

  afterEach(() => {
    rmSync(runsDir, { recursive: true, force: true });
  });

  function writeNight(...lines: string[]) {
    writeFileSync(join(runsDir, `${night}.jsonl`), lines.join('\n'));
  }

  function runLine(job: string) {
    return JSON.stringify({ at, job, status: 'ok', owner });
  }

  function requestDigest() {
    const app = createApp({ adapter: 'shim', installed: at, beatEverySeconds: 60, runsDir });
    return Promise.all([app.request(`/digest/${night}`), app.request(`/api/digest/${night}`)]);
  }

  function tableJobs(html: string) {
    const table = html.match(/<table\b[^>]*>[\s\S]*?<\/table>/i);
    expect(table).not.toBeNull();
    return table?.[0].match(/digest-job-[a-z]+/g) ?? [];
  }

  it('returns the same sorted jobs in HTML and JSON', async () => {
    writeNight(runLine('digest-job-zulu'), runLine('digest-job-alpha'));

    const [page, api] = await requestDigest();
    expect(page.status).toBe(200);
    expect(api.status).toBe(200);
    const digest: NightDigest = await api.json();
    const jobs = digest.rows.map(({ job }) => job);
    expect(jobs).toEqual(['digest-job-alpha', 'digest-job-zulu']);
    expect(tableJobs(await page.text())).toEqual(jobs);
  });

  it('returns 404 in HTML and JSON when the night does not exist', async () => {
    const [page, api] = await requestDigest();

    expect(page.status).toBe(404);
    expect(api.status).toBe(404);
  });

  it('returns an empty digest for an empty night file', async () => {
    writeNight();

    const [page, api] = await requestDigest();
    expect(page.status).toBe(200);
    expect(api.status).toBe(200);
    expect(await page.text()).toMatch(/nothing ran/i);
    const digest: NightDigest = await api.json();
    expect(digest.rows).toEqual([]);
  });

  it('counts malformed lines in both formats without dropping a valid row', async () => {
    writeNight('{broken json', runLine('digest-job-alpha'), 'not json');

    const [page, api] = await requestDigest();
    expect(page.status).toBe(200);
    expect(api.status).toBe(200);
    const html = await page.text();
    expect(tableJobs(html)).toEqual(['digest-job-alpha']);
    expect(html.replace(/<[^>]+>/g, ' ')).toMatch(/\b2\s+bad\s+lines?\b|\bbad\s+lines?(?:\(s\))?\s*:?\s*2\b/i);
    expect(await api.json()).toEqual({
      rows: [
        {
          job: 'digest-job-alpha',
          owner,
          runs: 1,
          retries: 0,
          lastStatus: 'ok',
          lastError: null,
          firstAt: at,
          lastAt: at,
        },
      ],
      counts: { ok: 1, retry: 0, fail: 0 },
      badLines: 2,
    } satisfies NightDigest);
  });
});
