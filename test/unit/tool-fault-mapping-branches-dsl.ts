import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  harness,
  type Row,
} from './tool-fault-mapping-harness.js';
import {
  magic0,
  magic0x00,
  magic0x61,
  magic0x62,
  magic1,
} from '../magic-numbers.js';
import {
  namedKey70,
  namedKey74,
} from '../named-keys.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { grepTool } from '../../src/tools/grep.js';
import { gunzipTool } from '../../src/tools/gzip.js';
import { pathExists } from '../helpers.js';

export const expectFiles = async (root: string, names: readonly string[]): Promise<void> => {
  await Promise.all(
    names.map(async (name: string): Promise<void> => {
      expect(await pathExists(path.join(root, name))).toBe(true);
    }),
  );
};

export const DSL_ROWS_A: readonly Row[] = [
  [
    'walks grep trees including directory entries',
    grepTool,
    {
      paths: ['.'],
      pattern: 'needle',
      recursive: true,
    },
    { exitCode: magic0, stdoutContains: 'b.txt:needle' },
    async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
      await fs.mkdir(path.join(root, 'sub'));
      await harness.put(
        root,
        'a.txt',
        'needle\n',
      );
      await harness.put(
        root,
        path.join('sub', 'b.txt'),
        'needle\n',
      );
    },
  ],
  [
    'reports a binary grep file that does not match',
    grepTool,
    { paths: ['bin.dat'], pattern: 'zzz' },
    {
      before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
        await harness.put(
          root,
          'bin.dat',
          Buffer.from([
            magic0x61,
            magic0x00,
            magic0x62,
          ]),
        );
      },
      exitCode: magic1,
      stdoutEquals: '',
    },
  ],
  [
    'prints each grep context row once across overlapping windows',
    grepTool,
    {
      context: magic1,
      paths: ['rows.txt'],
      pattern: 'one|two',
    },
    { stdoutEquals: 'one\ntwo\nthree\n' },
    async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
      await harness.put(
        root,
        'rows.txt',
        'one\ntwo\nthree\nfour\n',
      );
    },
  ],
  [
    'maps a corrupt gunzip stdin',
    gunzipTool,
    {},
    { error: 'io', stdin: 'not gzip' },
  ],
  [
    'prefixes grep match-only output with file names and line numbers',
    grepTool,
    {
      lineNumbers: true,
      onlyMatching: true,
      paths: ['a.txt', 'b.txt'],
      pattern: 'foo',
    },
    { stdoutEquals: 'a.txt:1:foo\nb.txt:1:foo\n' },
    async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
      await harness.files(root, { [namedKey70]: 'foo bar\n', [namedKey74]: 'foo baz\n' });
    },
  ],
];
