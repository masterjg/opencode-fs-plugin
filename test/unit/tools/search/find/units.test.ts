import { expect, it } from 'vitest';
import { EvalFindExpression } from '@/tools/search/find/expressions/eval-find-expression.js';
import { support as findSupport } from '@support/tools/search/find/support.js';
import { unitFixtures as findUnitFixtures } from '@support/tools/search/find/unit-fixtures.js';
import { FindType as MatchFindType } from '@/tools/search/find/match/find-type.js';
import { NO_VALUE } from '@/core/no-value.js';
import { SignedNumberMatcher } from '@/tools/search/find/expressions/signed-number-matcher.js';
import { statViewSupport } from '@support/fs/stat-view-support.js';

it('parses signed numeric expressions', (): void => {
  const matcher = new SignedNumberMatcher();
  expect(matcher.split('+5')).toEqual({ body: '5', sign: findUnitFixtures.positiveSign });
  expect(matcher.split('-5')).toEqual({ body: '5', sign: findUnitFixtures.negativeSign });
  expect(matcher.split('5')).toEqual({ body: '5', sign: findUnitFixtures.exactSign });
});

it('compares upper-bound signed expressions', (): void => {
  const matcher = new SignedNumberMatcher();
  expect(matcher.compare(
    findUnitFixtures.higherActualValue,
    findUnitFixtures.positiveSign,
    findUnitFixtures.expectedComparisonValue,
  )).toBe(true);
  expect(matcher.compare(
    findUnitFixtures.matchingActualValue,
    findUnitFixtures.positiveSign,
    findUnitFixtures.expectedComparisonValue,
  )).toBe(false);
  expect(matcher.compare(
    findUnitFixtures.lowerActualValue,
    findUnitFixtures.negativeSign,
    findUnitFixtures.expectedComparisonValue,
  )).toBe(true);
});

it('compares lower-bound signed expressions', (): void => {
  const matcher = new SignedNumberMatcher();
  expect(matcher.compare(
    findUnitFixtures.matchingActualValue,
    findUnitFixtures.negativeSign,
    findUnitFixtures.expectedComparisonValue,
  )).toBe(false);
  expect(matcher.compare(
    findUnitFixtures.matchingActualValue,
    findUnitFixtures.exactSign,
    findUnitFixtures.expectedComparisonValue,
  )).toBe(true);
  expect(matcher.compare(
    findUnitFixtures.higherActualValue,
    findUnitFixtures.exactSign,
    findUnitFixtures.expectedComparisonValue,
  )).toBe(false);
});

it('matches decimal numeric expressions', (): void => {
  const matcher = new SignedNumberMatcher();
  expect(matcher.matches(
    findUnitFixtures.fractionalSizeQuantity,
    '2',
    true,
  )).toBe(true);
  expect(matcher.matches(
    findUnitFixtures.fractionalSizeQuantity,
    '2',
    false,
  )).toBe(false);
  expect(matcher.matches(
    findUnitFixtures.fractionalSizeQuantity,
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
    runtimeOverrides: {
      /**
       * Implements the configured callback.
       *
       * @returns The resulting value.
       */
      statfs: async (): Promise<unknown> => await Promise.resolve(findUnitFixtures.fakeStatsFs),
    },
  });
});

it('falls back to hexadecimal filesystem types', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    const { value } = await findSupport.filesystemProbe(fixture);
    expect(value).toBe('0x1234');
  }, {
    runtimeOverrides: {
      /**
       * Handles the statfs operation.
       *
       * @returns The resulting value.
       */
      statfs: async (): Promise<unknown> => await Promise.resolve({
        ...findUnitFixtures.fakeStatsFs,
        type: findUnitFixtures.unknownMagic,
      }),
    },
  });
});

it('returns unknown for failing statfs reads', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    const { value } = await findSupport.filesystemProbe(fixture);
    expect(value).toBe('unknown');
  }, {
    runtimeOverrides: {
      /**
       * Implements the configured callback.
       *
       * @returns The resulting value.
       */
      statfs: async (): Promise<never> => await Promise.reject(
        new Error('statfs denied'),
      ),
    },
  });
});

it('evaluates same-file predicates', async (): Promise<void> => {
  await findSupport.withAlphaStats((stats): void => {
    const expressions = new EvalFindExpression();
    const base = {};
    expect(expressions.ownerMatches(stats, base)).toBe(true);
    expect(expressions.ownerMatches(stats, {
      ...base,
      samefile: { dev: stats.dev, ino: stats.ino },
    })).toBe(true);
    expect(expressions.ownerMatches(stats, {
      ...base,
      samefile: { dev: stats.dev, ino: stats.ino + findUnitFixtures.inodeOffset },
    })).toBe(false);
    expect(expressions.ownerMatches(stats, { ...base, gid: null })).toBe(false);
  });
});
