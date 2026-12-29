import { expect, it } from 'vitest';
import { Digits } from '@/core/support/numbers/digits.js';
import { EvalFindExpression } from '@/tools/search/find/expressions/eval-find-expression.js';
import { findSupport } from '@support/tools/search/find-support.js';
import { FindType as MatchFindType } from '@/tools/search/find/match/find-type.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { SignedNumberMatcher } from '@/tools/search/find/expressions/signed-number-matcher.js';
import { statViewSupport } from '@support/fs/stat-view-support.js';

const TMPFS_MAGIC = 0x01021994;
const UNKNOWN_MAGIC = 0x1234;
const TWO_POINT_FIVE = 2.5;
const FAKE_STATS_FS = {
  bavail: Digits.zero,
  bfree: Digits.zero,
  blocks: Digits.zero,
  bsize: Digits.zero,
  ffree: Digits.zero,
  files: Digits.zero,
  frsize: Digits.zero,
  type: TMPFS_MAGIC,
};

it('parses signed numeric expressions', (): void => {
  const matcher = new SignedNumberMatcher();
  expect(matcher.split('+5')).toEqual({ body: '5', sign: Digits.one });
  expect(matcher.split('-5')).toEqual({ body: '5', sign: -Digits.one });
  expect(matcher.split('5')).toEqual({ body: '5', sign: Digits.zero });
});

it('compares upper-bound signed expressions', (): void => {
  const matcher = new SignedNumberMatcher();
  expect(matcher.compare(
    Digits.two,
    Digits.one,
    Digits.one,
  )).toBe(true);
  expect(matcher.compare(
    Digits.one,
    Digits.one,
    Digits.one,
  )).toBe(false);
  expect(matcher.compare(
    Digits.zero,
    -Digits.one,
    Digits.one,
  )).toBe(true);
});

it('compares lower-bound signed expressions', (): void => {
  const matcher = new SignedNumberMatcher();
  expect(matcher.compare(
    Digits.one,
    -Digits.one,
    Digits.one,
  )).toBe(false);
  expect(matcher.compare(
    Digits.one,
    Digits.zero,
    Digits.one,
  )).toBe(true);
  expect(matcher.compare(
    Digits.two,
    Digits.zero,
    Digits.one,
  )).toBe(false);
});

it('matches decimal numeric expressions', (): void => {
  const matcher = new SignedNumberMatcher();
  expect(matcher.matches(
    TWO_POINT_FIVE,
    '2',
    true,
  )).toBe(true);
  expect(matcher.matches(
    TWO_POINT_FIVE,
    '2',
    false,
  )).toBe(false);
  expect(matcher.matches(
    TWO_POINT_FIVE,
    '+2',
    false,
  )).toBe(true);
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
    const { stats, type } = await findSupport.filesystemProbe(fixture);
    expect(await type.matchesFilesystem(
      'alpha',
      stats,
      {},
    )).toBe(true);
    expect(await type.matchesFilesystem(
      'alpha',
      stats,
      { fstype: 'tmpfs' },
    )).toBe(true);
    expect(await type.matchesFilesystem(
      'alpha',
      stats,
      { fstype: 'ext4' },
    )).toBe(false);
  }, {
    runtimeOverrides: { statfs: async (): Promise<unknown> => await Promise.resolve(FAKE_STATS_FS) },
  });
});

it('falls back to hexadecimal filesystem types', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    const { value } = await findSupport.filesystemProbe(fixture);
    expect(value).toBe('0x1234');
  }, {
    runtimeOverrides: {
      statfs: async (): Promise<unknown> => await Promise.resolve({
        ...FAKE_STATS_FS,
        type: UNKNOWN_MAGIC,
      }),
    },
  });
});

it('returns unknown for failing statfs reads', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    const { value } = await findSupport.filesystemProbe(fixture);
    expect(value).toBe('unknown');
  }, {
    runtimeOverrides: { statfs: async (): Promise<never> => await Promise.reject(
      new Error('statfs denied'),
    ) },
  });
});

it('evaluates same-file predicates', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    const stats = await findSupport.alphaStats(fixture);
    const expressions = new EvalFindExpression();
    const base = {};
    expect(expressions.ownerMatches(stats, base)).toBe(true);
    expect(expressions.ownerMatches(stats, {
      ...base,
      samefile: { dev: stats.dev, ino: stats.ino },
    })).toBe(true);
    expect(expressions.ownerMatches(stats, {
      ...base,
      samefile: { dev: stats.dev, ino: stats.ino + Digits.one },
    })).toBe(false);
    expect(expressions.ownerMatches(stats, { ...base, gid: null })).toBe(false);
  });
});
