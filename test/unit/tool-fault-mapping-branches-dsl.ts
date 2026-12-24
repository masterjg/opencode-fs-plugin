import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  harness,
  type Row,
  row,
} from './tool-fault-mapping-harness.js';
import { namedKey70, namedKey74 } from '../named-keys.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { grepTool } from '../../src/tools/grep.js';
import { gunzipTool } from '../../src/tools/gzip.js';
import { mv } from '../magic-numbers.js';
import { pathExists } from '../helpers.js';
import type { Prepare } from './tool-fault-mapping-row-types.js';
import { seedFor } from './tool-fault-mapping-failures.js';

/** Asserts every named file exists under a root. */
export const expectFiles = async (root: string, names: readonly string[]): Promise<void> => {
  await Promise.all(
    names.map(async (name: string): Promise<void> => {
      expect(await pathExists(path.join(root, name))).toBe(true);
    }),
  );
};

const GREP_WALK_INPUT = { ...{ paths: ['.'], pattern: 'needle' }, ...{ recursive: true } };
const GREP_BIN_INPUT = { paths: ['bin.dat'], pattern: 'zzz' };
const GREP_CONTEXT_INPUT = { ...{ context: mv('magic1'), paths: ['rows.txt'] }, ...{ pattern: 'one|two' } };
const GREP_MATCH_INPUT = {
  ...{ lineNumbers: true, onlyMatching: true },
  ...{ paths: ['a.txt', 'b.txt'], pattern: 'foo' },
};
const CONTEXT_EXPECT = { ...{ stdoutEquals: 'one\ntwo\nthree\n' } };
const MATCH_EXPECT = { ...{ stdoutEquals: 'a.txt:1:foo\nb.txt:1:foo\n' } };

const prepareWalk = async (context: DeepReadonly<CaseContext>): Promise<void> => {
  const { root } = context;
  await fs.mkdir(path.join(root, 'sub'));
  await seedFor(root)([['a.txt', 'needle\n'], ['sub/b.txt', 'needle\n']]);
};

const prepareBin: Prepare = async (context): Promise<void> => {
  const { root } = context;
  await seedFor(root)([['bin.dat', Buffer.from('a\0b')]]);
};

const BIN_EXPECT = {
  before: prepareBin,
  exitCode: mv('magic1'),
  stdoutEquals: '',
};

const prepareRows = async function prepareRows({ root }: DeepReadonly<CaseContext>): Promise<void> {
  const content: string = 'one\ntwo\nthree\nfour\n';
  await harness.put(
    root,
    'rows.txt',
    content,
  );
};

const prepareMatch: Prepare = async function prepareMatch({ root }): Promise<void> {
  await harness.files(root, { [namedKey70]: 'foo bar\n', [namedKey74]: 'foo baz\n' });
};

export const DSL_ROWS_A: readonly Row[] = [
  [
    'walks grep trees including directory entries',
    grepTool,
    GREP_WALK_INPUT,
    { exitCode: mv('magic0'), stdoutContains: 'b.txt:needle' },
    prepareWalk,
  ],
  [
    'reports a binary grep file that does not match',
    grepTool,
    GREP_BIN_INPUT,
    { ...BIN_EXPECT },
  ],
  row(
    'prints each grep context row once across overlapping windows',
    grepTool,
    GREP_CONTEXT_INPUT,
    CONTEXT_EXPECT,
    prepareRows,
  ),
  [
    'maps a corrupt gunzip stdin',
    gunzipTool,
    {},
    { error: 'io', stdin: 'not gzip' },
  ],
  [
    'prefixes grep match-only output with file names and line numbers',
    grepTool,
    GREP_MATCH_INPUT,
    { ...MATCH_EXPECT },
    prepareMatch,
  ],
];
