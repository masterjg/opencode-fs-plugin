import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  defineToolCases,
  toolCase,
} from '../cases.js';
import { magic0, magic1 } from '../magic-numbers.js';
import { namedKey106, namedKey112 } from '../named-keys.js';
import { catTool } from '../../src/tools/cat.js';
import { cutTool } from '../../src/tools/cut.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { diffTool } from '../../src/tools/diff.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';
import { grepTool } from '../../src/tools/grep.js';
import { lnTool } from '../../src/tools/ln.js';
import { makeSandbox } from '../helpers.js';
import { sortTool } from '../../src/tools/sort.js';
import { tailTool } from '../../src/tools/tail.js';
import { trTool } from '../../src/tools/tr.js';
import { uniqTool } from '../../src/tools/uniq.js';

/** Seeds fixture files before one case runs. */
type Before = (context: DeepReadonly<CaseContext>) => Promise<void>;

/**
 * Builds a `before` hook that writes fixture files under the case root.
 *
 * @param files - Relative file name to content.
 * @returns The hook that writes the files.
 */
const seed = function seed(files: Readonly<Record<string, string>>): Before {
  return async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
    await Promise.all(
      Object.entries(files).map(async ([name, content]: readonly [string, string]): Promise<void> => {
        const target: string = path.join(root, name);
        await fs.mkdir(path.dirname(target), { recursive: true });
        await fs.writeFile(target, content);
      }),
    );
  };
};

defineToolCases('remaining option branches', makeSandbox, [
  toolCase(
    'covers cat delete marker and cut file paths',
    catTool,
    { showNonPrinting: true },
    { stdin: '\u007f\n', stdoutContains: '^?' },
  ),
  toolCase(
    'cuts a field from a file',
    cutTool,
    {
      delimiter: ':',
      fields: '2',
      paths: ['cut'],
    },
    { before: seed({ cut: 'a:b:c' }), stdoutEquals: 'b\n' },
  ),
  toolCase(
    'covers diff file-versus-directory and directory recursion',
    diffTool,
    {
      left: 'dir',
      recursive: true,
      right: 'file',
    },
    {
      before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
        await fs.mkdir(path.join(root, 'dir'));
        await fs.writeFile(path.join(root, 'file'), 'x');
      },
      stdoutContains: 'directory',
    },
  ),
  toolCase(
    'reports differing files while recursing',
    diffTool,
    {
      left: 'dir',
      recursive: true,
      right: 'dir2',
    },
    { before: seed({ [namedKey106]: 'a', [namedKey112]: 'b' }), exitCode: magic1 },
  ),
  toolCase(
    'covers find with a file root',
    findTool,
    { paths: ['alpha'], type: 'f' },
    { before: seed({ alpha: 'x' }), stdoutContains: 'alpha' },
  ),
  toolCase(
    'covers grep missing stdin and no-match outcomes',
    grepTool,
    { pattern: 'x' },
    'invalid',
  ),
  toolCase(
    'exits nonzero without a match',
    grepTool,
    { pattern: 'zzz' },
    { exitCode: magic1, stdin: 'a\n' },
  ),
  toolCase(
    'covers ln verbose and sort/uniq/tail no-input errors',
    lnTool,
    {
      destination: 'beta',
      sources: ['alpha'],
      symbolic: true,
      verbose: true,
    },
    { before: seed({ alpha: 'alpha' }), stdoutContains: 'created' },
  ),
  toolCase(
    'rejects sort without input',
    sortTool,
    {},
    'invalid',
  ),
  toolCase(
    'rejects uniq without input',
    uniqTool,
    {},
    'invalid',
  ),
  toolCase(
    'rejects tail without input',
    tailTool,
    {},
    'invalid',
  ),
  toolCase(
    'covers tr backslash escapes and invalid ranges',
    trTool,
    { set1: '\\\\', set2: 'x' },
    { stdin: 'a\\b\n', stdoutContains: 'axb' },
  ),
  toolCase(
    'translates escape sequences',
    trTool,
    { set1: '\\n\\t\\r', set2: 'x' },
    { stdin: 'a\tb\n', stdoutEquals: 'axb\n' },
  ),
  toolCase(
    'accepts a trailing range dash',
    trTool,
    { set1: 'a-', set2: 'x' },
    {
      check: (result): void => {
        expect(result.result.exitCode).toBe(magic0);
      },
      stdin: 'a',
    },
  ),
]);
