import { mkdtempSync, rmdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { readNight } from '../src/digest/read.js';

describe('readNight', () => {
  it('counts the malformed sample line and retains jobs with no owner', () => {
    const digest = readNight('runs', '2026-10-28');
    expect(digest?.badLines).toBe(1);
    expect(digest?.rows).toHaveLength(5);
    expect(digest?.rows.find(({ job }) => job === 'digest/render')).toMatchObject({ owner: null });
    expect(digest?.rows.find(({ job }) => job === 'fixtures/refresh')).toMatchObject({
      runs: 4, retries: 3, lastStatus: 'ok', lastError: 'upstream 503',
    });
  });

  it('uses chronological order, preserves offsets and counts invalid records', () => {
    const dir = mkdtempSync(join(tmpdir(), 'rig-reader-'));
    try {
      writeFileSync(join(dir, '2026-10-28.jsonl'), [
        '{"at":"2026-10-28T22:06:00+00:00","job":"batch","status":"ok","owner":null}',
        '{"at":"2026-10-28T23:05:00+01:00","job":"batch","status":"retry","owner":"lane","error":"busy"}',
        '{"at":"not a date","job":"invalid","status":"ok","owner":null}',
      ].join('\n'));
      expect(readNight(dir, '2026-10-28')).toEqual({
        rows: [{
          job: 'batch', owner: null, runs: 2, retries: 1, lastStatus: 'ok', lastError: 'busy',
          firstAt: '2026-10-28T23:05:00+01:00', lastAt: '2026-10-28T22:06:00+00:00',
        }],
        counts: { ok: 1, retry: 1, fail: 0 },
        badLines: 1,
      });
    } finally {
      rmSync(join(dir, '2026-10-28.jsonl'), { force: true });
      rmdirSync(dir);
    }
  });
});
