import { expect, it } from 'vitest';
import { EvalFindExpression } from '@/tools/find/eval-find-expression.js';
import { findSupport } from '@support/tools/fs-read/find-support.js';
import { MatchFindTime } from '@/tools/find/match-find-time.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Stats } from 'node:fs';
import { TWO } from '@/core/support/numbers/two.js';

const DAY_MS = 86_400_000;

it('evaluates age windows and time fields deterministically', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    const stats = await findSupport.alphaStats(fixture);
    const clockOffset: number = TWO * DAY_MS;
    const time = new MatchFindTime((): number => stats.mtimeMs + clockOffset);
    expect(time.matchesAge(stats, {})).toBe(true);
    expect(time.matchesAge(stats, { mtime: '2' })).toBe(true);
    expect(time.matchesAge(stats, { mtime: '+1' })).toBe(true);
    expect(time.matchesAge(stats, { mtime: '-3' })).toBe(true);
    expect(time.matchesAge(stats, { mtime: '3' })).toBe(false);
    expect(time.matchesAge(stats, { mmin: '2880' })).toBe(true);
    expect(time.matchesAge(stats, { mmin: '100' })).toBe(false);
    expect(time.matchesAge(stats, { mmin: '+100' })).toBe(true);
    expect(time.matchesAge(stats, { mmin: '100', mtime: '+1' })).toBe(false);
    expect(time.timeValue(stats, 'a')).toBe(stats.atimeMs);
    expect(time.timeValue(stats, 'B')).toBe(stats.birthtimeMs);
    expect(time.timeValue(stats, 'c')).toBe(stats.ctimeMs);
    expect(time.timeValue(stats, 'm')).toBe(stats.mtimeMs);
    expect(time.timeValue(stats, 'z')).toBe(stats.mtimeMs);
  });
});

it('evaluates newer references with deterministic clocks', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    const stats = await findSupport.alphaStats(fixture);
    const time = new MatchFindTime((): number => stats.mtimeMs);
    const cache: Map<string, string> = new Map();
    expect(time.newerMatches(stats, { fstypeCache: cache })).toBe(true);
    expect(time.newerMatches(stats, { fstypeCache: cache, newer: stats.mtimeMs })).toBe(false);
    expect(time.newerMatches(stats, { fstypeCache: cache, newer: stats.mtimeMs - ONE })).toBe(true);
    expect(time.newerMatches(stats, {
      fstypeCache: cache,
      newerXY: {
        value: stats.mtimeMs,
        xLetter: 'm',
        yLetter: 'm',
      },
    })).toBe(false);
    expect(time.newerMatches(stats, {
      fstypeCache: cache,
      newerXY: {
        value: stats.mtimeMs - ONE,
        xLetter: 'm',
        yLetter: 'm',
      },
    })).toBe(true);
  });
});

it('rejects same-file matches on a different device', async (): Promise<void> => {
  await findSupport.withFixture(async (workspace): Promise<void> => {
    const stats = await findSupport.alphaStats(workspace);
    const expressions = new EvalFindExpression();
    const base = { fstypeCache: new Map<string, string>() };
    const skewed = new Proxy(stats, {
      get(target: Ro<Stats>, property): unknown {
        if (property === 'dev') {
          return target.dev + ONE;
        }
        return Reflect.get(target, property);
      },
    });
    expect(expressions.ownerMatches(skewed, {
      ...base,
      samefile: { dev: stats.dev, ino: stats.ino },
    })).toBe(false);
  });
});
