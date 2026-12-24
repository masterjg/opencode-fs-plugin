import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  arHeader,
  cpioEntry,
  expectUptime,
  FAKE_DATE,
  seed,
  seedArchive,
} from './batch1-branches-support.js';
import {
  type BeforeHook,
  buildToolCases,
  type CheckHook,
} from '../case-builder.js';
import type { CaseContext, ToolCase } from '../cases.js';
import {
  EIGHT,
  FIVE,
  FOUR,
  NINE,
  NUMBER_110,
  NUMBER_32,
  ONE,
  SEVEN,
  SIX,
  TEN,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { hookValue, stateExpect } from '../fixture-values.js';
import { cpioRun } from './batch1-archive-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { localIso } from '../../src/tools/date.js';
import { NUMBER_99 } from '../numbers.js';
import { withProperty } from '../values.js';

/** CASES_B branch cases. */
const Q1: unknown = [
  {
    expect: stateExpect({ before: ZERO, stdoutEquals: '' }),
    input: { left: 'empty1', right: 'empty2' },
    name: 'covers dd limits and comm read failures: comm compares empty files',
    tool: 'comm',
  },
  {
    expect: stateExpect({
      check: ZERO,
      stdoutMatches: withProperty('$regexp', ['^\\d{4}-\\d{2}-\\d{2}T', 'u']),
    }),
    input: { },
    name: 'covers date defaults, findmnt headers and uptime durations: date defaults to ISO output',
    tool: 'date',
  },
  {
    expect: stateExpect({ check: ONE, stdoutContains: 'TARGET SOURCE FSTYPE OPTIONS' }),
    input: { },
    name: 'covers date defaults, findmnt headers and uptime durations: findmnt prints the default header',
    tool: 'findmnt',
  },
  {
    expect: stateExpect({ before: ONE, stdoutEquals: 'b.txt\n' }),
    input: { archive: 'blank.a', mode: 'list' },
    name: 'skips symbol tables and defaults blank ar fields: ar lists a blank member header',
    tool: 'ar',
  },
  {
    expect: stateExpect({ before: TWO, metadata: { extracted: hookValue(ZERO) } }),
    input: { archive: 'blank.a', mode: 'extract' },
    name: 'skips symbol tables and defaults blank ar fields: ar extracts a blank member header',
    tool: 'ar',
  },
  {
    expect: stateExpect({ before: THREE, error: 'archive' }),
    input: { archive: 'trunc.a', mode: 'list' },
    name: 'rejects truncated and unsafe ar archives: ar rejects a truncated member',
    tool: 'ar',
  },
  {
    expect: stateExpect({ before: FOUR, error: 'archive' }),
    input: { archive: 'evil.a', mode: 'extract' },
    name: 'rejects truncated and unsafe ar archives: ar rejects a traversal member',
    tool: 'ar',
  },
  {
    expect: stateExpect({ before: FIVE, error: 'archive' }),
    input: { archive: 'short.cpio', mode: 'list' },
    name: 'handles cpio truncation, bad magic and unsafe members: cpio rejects a truncated header',
    tool: 'cpio',
  },
  {
    expect: stateExpect({ before: SIX, error: 'archive' }),
    input: { archive: 'bad.cpio', mode: 'list' },
    name: 'handles cpio truncation, bad magic and unsafe members: cpio rejects bad magic',
    tool: 'cpio',
  },
  {
    expect: stateExpect({ before: SEVEN, error: 'archive' }),
    input: {
      archive: 'evil.cpio',
      directory: 'out',
      mode: 'extract',
    },
    name: 'handles cpio truncation, bad magic and unsafe members: cpio rejects a traversal member',
    tool: 'cpio',
  },
  {
    expect: stateExpect({ before: EIGHT, stdoutEquals: 'stdin\n' }),
    input: { archive: 'stdin.cpio', mode: 'list' },
    name: 'handles cpio truncation, bad magic and unsafe members: cpio lists a member created from stdin',
    tool: 'cpio',
  },
  {
    expect: stateExpect({ before: NINE, stdoutEquals: 'file\n' }),
    input: { archive: 'plain.cpio', mode: 'list' },
    name: 'handles cpio truncation, bad magic and unsafe members: cpio lists a member created from paths',
    tool: 'cpio',
  },
  {
    expect: stateExpect({ before: TEN, metadata: { extracted: hookValue(ZERO) } }),
    input: { archive: 'plain.cpio', mode: 'extract' },
    name: 'handles cpio truncation, bad magic and unsafe members: cpio extracts a plain member',
    tool: 'cpio',
  },
];
const blankHeader = arHeader(
  'b.txt',
  ZERO,
  { ...{ gid: '', mode: '' }, ...{ mtime: '', uid: '' } },
);
const blankArchive = seedArchive('blank.a', [
  '!<arch>\n',
  arHeader('/', ZERO),
  blankHeader,
]);
const seedStdinCpio = async ({ sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const request: Record<string, unknown> = { ...{ archive: 'stdin.cpio', input: 'x' }, mode: 'create' };
  await cpioRun(sb, request);
};
const seedPlainCpio = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await fs.writeFile(path.join(root, 'file'), 'x');
  const request: Record<string, unknown> = { ...{ archive: 'plain.cpio', mode: 'create' }, paths: ['file'] };
  await cpioRun(sb, request);
};
const Q1B: readonly BeforeHook[] = [
  seed({ empty1: '', empty2: '' }),
  blankArchive,
  blankArchive,
  seed({ ...withProperty('trunc.a', `!<arch>\n${arHeader('a', NUMBER_99)}`) }),
  seedArchive('evil.a', ['!<arch>\n', arHeader('../evil', ZERO)]),
  seed({ ...withProperty('short.cpio', '070701') }),
  seed({ ...withProperty('bad.cpio', Buffer.alloc(NUMBER_110, NUMBER_32)) }),
  seedArchive('evil.cpio', [cpioEntry('../evil'), cpioEntry('TRAILER!!!')]),
  seedStdinCpio,
  seedPlainCpio,
  seedPlainCpio,
];
const Q1C: readonly CheckHook[] = [
  (): void => {
    expect(localIso(FAKE_DATE)).toBe('2020-01-02T03:04:05-02:00');
  },
  expectUptime,
];
const Q1V: readonly unknown[] = [ONE];
const Q1H = { ...{ before: Q1B, check: Q1C }, ...{ values: Q1V } };
export const CASES_B: readonly ToolCase[] = buildToolCases(Q1, Q1H);
