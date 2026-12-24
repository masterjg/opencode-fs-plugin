import * as path from 'node:path';
import type { BeforeHook, CheckHook } from '../case-builder.js';
import {
  cpioRun,
  setup,
  treeArchive,
} from './batch1-archive-support.js';
import {
  defineBatchSuite,
  expectSymlink,
  repeatHooks,
} from './batch1-suite.js';
import { fixtureSuite, stateExpect } from '../fixture-values.js';
import {
  FOUR,
  ONE,
  THREE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { RunSpecResult } from '../helpers.js';

const Q1: unknown = fixtureSuite('archive tools', [
  {
    expect: stateExpect({ before: ZERO, stdoutContains: 'tree/a' }),
    input: {
      archive: 'tree.cpio',
      mode: 'create',
      paths: ['tree'],
      verbose: true,
    },
    name: 'cpio creates, lists and extracts trees: create',
    tool: 'cpio',
  },
  {
    expect: stateExpect({ before: ONE, stdoutContains: 'tree/sub/b' }),
    input: { archive: 'tree.cpio', mode: 'list' },
    name: 'cpio creates, lists and extracts trees: list',
    tool: 'cpio',
  },
  {
    expect: stateExpect({
      before: TWO,
      check: ZERO,
      file: { content: 'a\n', path: 'out/tree/a' },
    }),
    input: {
      archive: 'tree.cpio',
      directory: 'out',
      mode: 'extract',
    },
    name: 'cpio creates, lists and extracts trees: extract',
    tool: 'cpio',
  },
  {
    expect: stateExpect({ before: THREE, stdoutEquals: 'tree/a\n' }),
    input: {
      archive: 'tree.cpio',
      members: ['tree/a'],
      mode: 'list',
    },
    name: 'cpio creates, lists and extracts trees: filtered list',
    tool: 'cpio',
  },
  {
    expect: { stdoutContains: 'hello.txt' },
    input: {
      archive: 'stream.cpio',
      input: 'hello',
      member: 'hello.txt',
      mode: 'create',
      verbose: true,
    },
    name: 'cpio accepts stream input and rejects unsafe or corrupt archives: create from input',
    tool: 'cpio',
  },
  {
    expect: stateExpect({ before: FOUR, stdoutEquals: 'hello.txt\n' }),
    input: { archive: 'stream.cpio', mode: 'list' },
    name: 'cpio accepts stream input and rejects unsafe or corrupt archives: list stream',
    tool: 'cpio',
  },
  {
    expect: 'invalid',
    input: { archive: 'bad.cpio', mode: 'create' },
    name: 'cpio accepts stream input and rejects unsafe or corrupt archives: missing source',
    tool: 'cpio',
  },
  {
    expect: 'archive',
    input: {
      archive: 'bad.cpio',
      input: 'x',
      member: '../evil',
      mode: 'create',
    },
    name: 'cpio accepts stream input and rejects unsafe or corrupt archives: unsafe member',
    tool: 'cpio',
  },
]);
const streamArchive = async ({ sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const req: Record<string, unknown> = { ...{ archive: 'stream.cpio', input: 'hello' } };
  req.member = 'hello.txt';
  req.mode = 'create';
  await cpioRun(sb, req);
};
const Q1B: readonly BeforeHook[] = [...repeatHooks(treeArchive, FOUR), streamArchive];
const Q1C: readonly CheckHook[] = [
  async (result: DeepReadonly<RunSpecResult<never>>, { root }): Promise<void> => {
    expect(result.result.metadata.extracted).toBeGreaterThan(ZERO);
    await expectSymlink(path.join(root, 'out/tree/link'));
  },
];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup } });
