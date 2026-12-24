import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  defineBatchSuite,
  fileHook,
  repeatHooks,
  writeHook,
} from './batch1-suite.js';
import {
  EIGHT,
  FIVE,
  FOUR,
  ONE,
  SEVEN,
  SIX,
  SIXTY,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import {
  fixtureSuite,
  hookValue,
  stateExpect,
} from '../fixture-values.js';
import { memberArchive, setup } from './batch1-archive-support.js';
import type { BeforeHook } from '../case-builder.js';

const writeLongName = fileHook('this-name-is-way-too-long-for-ar.txt', 'x');

const writePlain = writeHook({ plain: 'not an ar' });

const writeCorrupt = writeHook({ corrupt: `!<arch>\n${'x'.repeat(SIXTY)}` });

const Q1: unknown = fixtureSuite('archive tools', [
  {
    expect: stateExpect({ before: ZERO, metadata: { members: ['a.txt', 'b.txt'] } }),
    input: {
      archive: 'lib.a',
      mode: 'create',
      paths: ['a.txt', 'b.txt'],
    },
    name: 'ar creates, lists and extracts members: create',
    tool: 'ar',
  },
  {
    expect: stateExpect({ before: ONE, stdoutEquals: 'a.txt\nb.txt\n' }),
    input: { archive: 'lib.a', mode: 'list' },
    name: 'ar creates, lists and extracts members: list',
    tool: 'ar',
  },
  {
    expect: stateExpect({
      before: TWO,
      file: { content: 'alpha\n', path: 'out/a.txt' },
      metadata: { extracted: hookValue(ZERO) },
    }),
    input: {
      archive: 'lib.a',
      directory: 'out',
      mode: 'extract',
    },
    name: 'ar creates, lists and extracts members: extract',
    tool: 'ar',
  },
  {
    expect: stateExpect({ before: THREE, stdoutEquals: 'b.txt\n' }),
    input: {
      archive: 'lib.a',
      members: ['b.txt'],
      mode: 'list',
    },
    name: 'ar creates, lists and extracts members: filtered list',
    tool: 'ar',
  },
  {
    expect: stateExpect({ before: FOUR, metadata: { extracted: hookValue(ONE) } }),
    input: {
      archive: 'lib.a',
      directory: 'one',
      members: ['a.txt'],
      mode: 'extract',
    },
    name: 'ar creates, lists and extracts members: filtered extract',
    tool: 'ar',
  },
  {
    expect: stateExpect({ before: FIVE, error: 'invalid' }),
    input: {
      archive: 'bad.a',
      mode: 'create',
      paths: ['this-name-is-way-too-long-for-ar.txt'],
    },
    name: 'ar rejects long names, directories and corrupt archives: long name',
    tool: 'ar',
  },
  {
    expect: stateExpect({ before: SIX, error: 'not-file' }),
    input: {
      archive: 'bad.a',
      mode: 'create',
      paths: ['dir'],
    },
    name: 'ar rejects long names, directories and corrupt archives: directory',
    tool: 'ar',
  },
  {
    expect: 'invalid',
    input: { archive: 'bad.a', mode: 'create' },
    name: 'ar rejects long names, directories and corrupt archives: missing paths',
    tool: 'ar',
  },
  {
    expect: stateExpect({ before: SEVEN, error: 'archive' }),
    input: { archive: 'plain', mode: 'list' },
    name: 'ar rejects long names, directories and corrupt archives: plain text',
    tool: 'ar',
  },
  {
    expect: stateExpect({ before: EIGHT, error: 'archive' }),
    input: { archive: 'corrupt', mode: 'list' },
    name: 'ar rejects long names, directories and corrupt archives: corrupt header',
    tool: 'ar',
  },
]);
const Q1B: readonly BeforeHook[] = [
  ...repeatHooks(memberArchive, FIVE),
  writeLongName,
  async ({ root }): Promise<void> => {
    await fs.mkdir(path.join(root, 'dir'));
  },
  writePlain,
  writeCorrupt,
];
const Q1V: readonly unknown[] = [TWO, ONE];
defineBatchSuite(Q1, { ...{ before: Q1B, setup }, ...{ values: Q1V } });
