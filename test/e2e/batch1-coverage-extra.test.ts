import type { BeforeHook, CheckHook } from '../case-builder.js';
import { defineBatchSuite, repeatHooks } from './batch1-suite.js';
import {
  FIVE,
  FOUR,
  ONE,
  TEN,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { FIXTURES, setup } from './batch1-coverage-support.js';
import {
  fixtureSuite,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import { expect } from 'vitest';

const Q1: unknown = fixtureSuite('option and error branches', [
  {
    expect: { stdoutContains: '1970' },
    input: {
      format: 'date',
      utc: true,
      value: '@0',
    },
    name: 'covers date styles, ps misses and chown non-directories: utc date',
    tool: 'date',
  },
  {
    expect: stateExpect({ check: ZERO }),
    input: { format: 'date', value: '@0' },
    name: 'covers date styles, ps misses and chown non-directories: local date',
    tool: 'date',
  },
  {
    expect: { metadata: { processes: hookValue(ZERO) } },
    input: { command: 'definitely-not-running-xyz' },
    name: 'covers date styles, ps misses and chown non-directories: ps miss',
    tool: 'ps',
  },
  {
    expect: stateExpect({ before: ZERO, metadata: { changed: hookValue(TWO) } }),
    input: {
      paths: ['file'],
      recursive: true,
      uid: hookValue(ONE),
    },
    name: 'covers date styles, ps misses and chown non-directories: chown recursive',
    tool: 'chown',
  },
  {
    expect: { exitCode: hookValue(ZERO) },
    input: { paths: ['/'], quiet: true },
    name: 'covers mount, split and dd edge paths: mountpoint',
    tool: 'mountpoint',
  },
  {
    expect: stateExpect({ check: ONE }),
    input: { noHeader: true, paths: ['/tmp'] },
    name: 'covers mount, split and dd edge paths: findmnt',
    tool: 'findmnt',
  },
  {
    expect: stateExpect({ before: ONE, metadata: { files: ['xaa', 'xab'] } }),
    input: { input: 'data', lines: hookValue(TWO) },
    name: 'covers mount, split and dd edge paths: split default prefix',
    tool: 'split',
  },
  {
    expect: { metadata: { chunks: hookValue(THREE) }, stdin: '1\n2\n' },
    input: { lines: hookValue(TWO), prefix: 'p' },
    name: 'covers mount, split and dd edge paths: split stdin',
    tool: 'split',
  },
  {
    expect: stateExpect({ before: TWO, check: TWO }),
    input: {
      blockSize: hookValue(THREE),
      count: hookValue(TWO),
      input: 'data',
      seek: hookValue(TWO),
    },
    name: 'covers mount, split and dd edge paths: dd seek',
    tool: 'dd',
  },
  {
    expect: stateExpect({ before: THREE, metadata: { bytes: hookValue(ZERO) } }),
    input: {
      blockSize: hookValue(FOUR),
      input: 'data',
      skip: hookValue(FIVE),
    },
    name: 'covers mount, split and dd edge paths: dd past end',
    tool: 'dd',
  },
  {
    expect: 'not-found',
    input: { input: 'missing' },
    name: 'covers mount, split and dd edge paths: dd missing input',
    tool: 'dd',
  },
  {
    expect: stateExpect({ before: FOUR, metadata: { synced: hookValue(TWO) } }),
    input: { },
    name: 'covers default sync and verbose cpio extraction: sync',
    tool: 'sync',
  },
  {
    expect: stateExpect({ before: FIVE, stdoutEquals: 'm\n' }),
    input: {
      archive: 'a.cpio',
      directory: 'out',
      mode: 'extract',
      verbose: true,
    },
    name: 'covers default sync and verbose cpio extraction: cpio verbose extract',
    tool: 'cpio',
  },
]);
const seedData = FIXTURES.one('data', 'a\nb\n');
const Q1B: readonly BeforeHook[] = [
  FIXTURES.one('file', 'x'),
  ...repeatHooks(seedData, THREE),
  FIXTURES.one('seed', 'x'),
  FIXTURES.archive,
];
const Q1C: readonly CheckHook[] = [
  (result): void => expect(result.result.stdout.toString().length).toBeGreaterThan(ZERO),
  (result): void => expect(result.result.metadata.mounts).toBeGreaterThanOrEqual(ZERO),
  (result): void => {
    expect(result.result.stdout.subarray(ZERO, TWO)).toEqual(Buffer.alloc(TWO));
  },
];
const UID: number = process.getuid?.() ?? ZERO;
const Q1V: readonly unknown[] = [
  ...[...[ZERO, UID], ...[ONE, TWO]],
  ...[FOUR, TEN],
];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
