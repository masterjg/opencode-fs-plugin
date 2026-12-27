import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { EvalFindExpression } from '@/tools/find/eval-find-expression.js';
import { findSupport } from '@support/tools/fs-read/find-support.js';
import { MatchFindTime } from '@/tools/find/match-find-time.js';
import { MatchFindType } from '@/tools/find/match-find-type.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import { SignedNumberMatcher } from '@/tools/find/signed-number-matcher.js';
import type { StatsFs } from 'node:fs';
import { statViewSupport } from '@support/fs/stat-view-support.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const DAY_MS = 86_400_000;
const TMPFS_MAGIC = 0x01021994;
const UNKNOWN_MAGIC = 0x1234;
const TWO_POINT_FIVE = 2.5;
const FAKE_STATS_FS: StatsFs = {
  bavail: ZERO,
  bfree: ZERO,
  blocks: ZERO,
  bsize: ZERO,
  ffree: ZERO,
  files: ZERO,
  frsize: ZERO,
  type: TMPFS_MAGIC,
};

it('compares signed numeric expressions', (): void => {
  const matcher = new SignedNumberMatcher();
  expect(matcher.split('+5')).toEqual({ body: '5', sign: ONE });
  expect(matcher.split('-5')).toEqual({ body: '5', sign: -ONE });
  expect(matcher.split('5')).toEqual({ body: '5', sign: ZERO });
  expect(matcher.compare(TWO, ONE, ONE)).toBe(true);
  expect(matcher.compare(ONE, ONE, ONE)).toBe(false);
  expect(matcher.compare(ZERO, -ONE, ONE)).toBe(true);
  expect(matcher.compare(ONE, -ONE, ONE)).toBe(false);
  expect(matcher.compare(ONE, ZERO, ONE)).toBe(true);
  expect(matcher.compare(TWO, ZERO, ONE)).toBe(false);
  expect(matcher.matches(TWO_POINT_FIVE, '2', true)).toBe(true);
  expect(matcher.matches(TWO_POINT_FIVE, '2', false)).toBe(false);
  expect(matcher.matches(TWO_POINT_FIVE, '+2', false)).toBe(true);
});

it('classifies entry type characters', async (): Promise<void> => {
  await findSupport.withFixture((fixture): void => {
    const type = new MatchFindType(fixture.runtime);
    expect(type.typeOf(statViewSupport.statFor('directory'))).toBe('d');
    expect(type.typeOf(statViewSupport.statFor('symlink'))).toBe('l');
    expect(type.typeOf(statViewSupport.statFor('fifo'))).toBe('p');
    expect(type.typeOf(statViewSupport.statFor('socket'))).toBe('s');
    expect(type.typeOf(statViewSupport.statFor('file'))).toBe('f');
    expect(type.matches(statViewSupport.statFor('file'), NO_VALUE)).toBe(true);
    expect(type.matches(statViewSupport.statFor('file'), 'f')).toBe(true);
    expect(type.matches(statViewSupport.statFor('file'), 'd')).toBe(false);
  });
});

it('resolves and caches known filesystem types', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'x');
    const stats = await fixture.lstat('alpha.txt');
    const type = new MatchFindType(fixture.runtime);
    const cache = new Map<string, string>();
    expect(await type.matchesFilesystem('alpha', stats, { fstypeCache: cache })).toBe(true);
    expect(await type.matchesFilesystem('alpha', stats, { fstype: 'tmpfs', fstypeCache: cache }))
      .toBe(true);
    expect(await type.matchesFilesystem('alpha', stats, { fstype: 'ext4', fstypeCache: cache }))
      .toBe(false);
    expect(cache.get(String(stats.dev))).toBe('tmpfs');
  }, {
    runtimeOverrides: { statfs: async (): Promise<StatsFs> => await Promise.resolve(FAKE_STATS_FS) },
  });
});

it('falls back to hexadecimal and unknown filesystem types', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'x');
    const stats = await fixture.lstat('alpha.txt');
    const type = new MatchFindType(fixture.runtime);
    expect(await type.filesystemType('alpha', new Map<string, string>(), stats.dev)).toBe('0x1234');
  }, {
    runtimeOverrides: {
      statfs: async (): Promise<StatsFs> => await Promise.resolve({
        ...FAKE_STATS_FS,
        type: UNKNOWN_MAGIC,
      }),
    },
  });
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'x');
    const stats = await fixture.lstat('alpha.txt');
    const type = new MatchFindType(fixture.runtime);
    expect(await type.filesystemType('alpha', new Map<string, string>(), stats.dev)).toBe('unknown');
  }, { runtimeOverrides: { statfs: errorSupport.failingFs('EACCES', 'statfs denied') } });
});

it('evaluates age windows and time fields deterministically', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    const stats = await fixture.lstat('alpha.txt');
    const time = new MatchFindTime((): number => stats.mtimeMs + TWO * DAY_MS);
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
    await fixture.write('alpha.txt', 'alpha');
    const stats = await fixture.lstat('alpha.txt');
    const time = new MatchFindTime((): number => stats.mtimeMs);
    const cache = new Map<string, string>();
    expect(time.newerMatches(stats, { fstypeCache: cache })).toBe(true);
    expect(time.newerMatches(stats, { fstypeCache: cache, newer: stats.mtimeMs })).toBe(false);
    expect(time.newerMatches(stats, { fstypeCache: cache, newer: stats.mtimeMs - ONE })).toBe(true);
    expect(time.newerMatches(stats, {
      fstypeCache: cache,
      newerXY: { value: stats.mtimeMs, xLetter: 'm', yLetter: 'm' },
    })).toBe(false);
    expect(time.newerMatches(stats, {
      fstypeCache: cache,
      newerXY: { value: stats.mtimeMs - ONE, xLetter: 'm', yLetter: 'm' },
    })).toBe(true);
  });
});

it('evaluates same-file predicates', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    const stats = await fixture.lstat('alpha.txt');
    const expressions = new EvalFindExpression();
    const base = { fstypeCache: new Map<string, string>() };
    expect(expressions.ownerMatches(stats, base)).toBe(true);
    expect(expressions.ownerMatches(stats, {
      ...base,
      samefile: { dev: stats.dev, ino: stats.ino },
    })).toBe(true);
    expect(expressions.ownerMatches(stats, {
      ...base,
      samefile: { dev: stats.dev, ino: stats.ino + ONE },
    })).toBe(false);
    expect(expressions.ownerMatches(stats, { ...base, gid: null })).toBe(false);
  });
});

it('rejects same-file matches on a different device', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    const stats = await fixture.lstat('alpha.txt');
    const expressions = new EvalFindExpression();
    const base = { fstypeCache: new Map<string, string>() };
    const skewed = new Proxy(stats, {
      get(target, property): unknown {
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
