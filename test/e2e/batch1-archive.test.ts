import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  defineToolCases,
  toolCase,
} from '../cases.js';
import {
  magic0,
  magic1,
  magic2,
  magic60,
} from '../magic-numbers.js';
import {
  makeSandbox,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import { arTool } from '../../src/tools/ar.js';
import { cpioTool } from '../../src/tools/cpio.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';

/** Seeds a tree with a nested file and a symlink, then archives it. */
const treeArchive = async function treeArchive({ root, sb }: DeepReadonly<CaseContext>): Promise<void> {
  const base = path.join(root, 'tree');
  await fs.mkdir(path.join(base, 'sub'), { recursive: true });
  await Promise.all([
    fs.writeFile(path.join(base, 'a'), 'a\n'),
    fs.writeFile(path.join(base, 'sub/b'), 'b\n'),
    fs.symlink('a', path.join(base, 'link')),
  ]);
  const request = {
    archive: 'tree.cpio',
    mode: 'create',
    paths: ['tree'],
  };
  await runSpec(
    cpioTool,
    request,
    sb,
  );
};

/** Seeds two ar members and archives them. */
const memberArchive = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await Promise.all([
    fs.writeFile(path.join(root, 'a.txt'), 'alpha\n'),
    fs.writeFile(path.join(root, 'b.txt'), 'beta\n'),
  ]);
  await runSpec(
    arTool,
    {
      archive: 'lib.a',
      mode: 'create',
      paths: ['a.txt', 'b.txt'],
    },
    sb,
  );
};

defineToolCases('archive tools', async (): Promise<CaseContext> => await makeSandbox('fs-batch1-archive-'), [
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
  toolCase(
    'ar creates, lists and extracts members: create',
    arTool,
    {
      archive: 'lib.a',
      mode: 'create',
      paths: ['a.txt', 'b.txt'],
    },
    { before: memberArchive, metadata: { members: ['a.txt', 'b.txt'] } },
  ),
  toolCase(
    'ar creates, lists and extracts members: list',
    arTool,
    { archive: 'lib.a', mode: 'list' },
    { before: memberArchive, stdoutEquals: 'a.txt\nb.txt\n' },
  ),
  toolCase(
    'ar creates, lists and extracts members: extract',
    arTool,
    {
      archive: 'lib.a',
      directory: 'out',
      mode: 'extract',
    },
    {
      before: memberArchive,
      file: { content: 'alpha\n', path: 'out/a.txt' },
      metadata: { extracted: magic2 },
    },
  ),
  toolCase(
    'ar creates, lists and extracts members: filtered list',
    arTool,
    {
      archive: 'lib.a',
      members: ['b.txt'],
      mode: 'list',
    },
    { before: memberArchive, stdoutEquals: 'b.txt\n' },
  ),
  toolCase(
    'ar creates, lists and extracts members: filtered extract',
    arTool,
    {
      archive: 'lib.a',
      directory: 'one',
      members: ['a.txt'],
      mode: 'extract',
    },
    { before: memberArchive, metadata: { extracted: magic1 } },
  ),
  toolCase(
    'ar rejects long names, directories and corrupt archives: long name',
    arTool,
    {
      archive: 'bad.a',
      mode: 'create',
      paths: ['this-name-is-way-too-long-for-ar.txt'],
    },
    {
      before: async ({ root }): Promise<void> =>
        await fs.writeFile(path.join(root, 'this-name-is-way-too-long-for-ar.txt'), 'x'),
      error: 'invalid',
    },
  ),
  toolCase(
    'ar rejects long names, directories and corrupt archives: directory',
    arTool,
    {
      archive: 'bad.a',
      mode: 'create',
      paths: ['dir'],
    },
    {
      before: async ({ root }): Promise<void> => {
        await fs.mkdir(path.join(root, 'dir'));
      },
      error: 'not-file',
    },
  ),
  toolCase(
    'ar rejects long names, directories and corrupt archives: missing paths',
    arTool,
    { archive: 'bad.a', mode: 'create' },
    'invalid',
  ),
  toolCase(
    'ar rejects long names, directories and corrupt archives: plain text',
    arTool,
    { archive: 'plain', mode: 'list' },
    {
      before: async ({ root }): Promise<void> => await fs.writeFile(path.join(root, 'plain'), 'not an ar'),
      error: 'archive',
    },
  ),
  toolCase(
    'ar rejects long names, directories and corrupt archives: corrupt header',
    arTool,
    { archive: 'corrupt', mode: 'list' },
    {
      before: async ({ root }): Promise<void> =>
        await fs.writeFile(path.join(root, 'corrupt'), `!<arch>\n${'x'.repeat(magic60)}`),
      error: 'archive',
    },
  ),
]);
