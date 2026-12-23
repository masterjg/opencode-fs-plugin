import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { defineToolCases, toolCase } from '../cases.js';
import {
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import { setup, treeArchive } from './batch1-archive-support.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { magic0 } from '../magic-numbers.js';

defineToolCases('archive tools', setup, [
  toolCase(
    'cpio creates, lists and extracts trees: create',
    cpioTool,
    {
      archive: 'tree.cpio',
      mode: 'create',
      paths: ['tree'],
      verbose: true,
    },
    { before: treeArchive, stdoutContains: 'tree/a' },
  ),
  toolCase(
    'cpio creates, lists and extracts trees: list',
    cpioTool,
    { archive: 'tree.cpio', mode: 'list' },
    { before: treeArchive, stdoutContains: 'tree/sub/b' },
  ),
  toolCase(
    'cpio creates, lists and extracts trees: extract',
    cpioTool,
    {
      archive: 'tree.cpio',
      directory: 'out',
      mode: 'extract',
    },
    {
      before: treeArchive,
      check: async (result: DeepReadonly<RunSpecResult<never>>, { root }): Promise<void> => {
        expect(result.result.metadata.extracted).toBeGreaterThan(magic0);
        expect((await fs.lstat(path.join(root, 'out/tree/link'))).isSymbolicLink()).toBe(true);
      },
      file: { content: 'a\n', path: 'out/tree/a' },
    },
  ),
  toolCase(
    'cpio creates, lists and extracts trees: filtered list',
    cpioTool,
    {
      archive: 'tree.cpio',
      members: ['tree/a'],
      mode: 'list',
    },
    { before: treeArchive, stdoutEquals: 'tree/a\n' },
  ),
  toolCase(
    'cpio accepts stream input and rejects unsafe or corrupt archives: create from input',
    cpioTool,
    {
      archive: 'stream.cpio',
      input: 'hello',
      member: 'hello.txt',
      mode: 'create',
      verbose: true,
    },
    { stdoutContains: 'hello.txt' },
  ),
  toolCase(
    'cpio accepts stream input and rejects unsafe or corrupt archives: list stream',
    cpioTool,
    { archive: 'stream.cpio', mode: 'list' },
    {
      before: async ({ sb }): Promise<void> => {
        await runSpec(
          cpioTool,
          {
            archive: 'stream.cpio',
            input: 'hello',
            member: 'hello.txt',
            mode: 'create',
          },
          sb,
        );
      },
      stdoutEquals: 'hello.txt\n',
    },
  ),
  toolCase(
    'cpio accepts stream input and rejects unsafe or corrupt archives: missing source',
    cpioTool,
    { archive: 'bad.cpio', mode: 'create' },
    'invalid',
  ),
  toolCase(
    'cpio accepts stream input and rejects unsafe or corrupt archives: unsafe member',
    cpioTool,
    {
      archive: 'bad.cpio',
      input: 'x',
      member: '../evil',
      mode: 'create',
    },
    'archive',
  ),
]);
