import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  defineToolCases,
  toolCase,
} from '../cases.js';
import {
  fixture,
  modeBits,
} from './tier1-support-fixtures.js';
import {
  namedKey105,
  namedKey110,
  namedKey70,
} from '../named-keys.js';
import { cpTool } from '../../src/tools/cp.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { magic0o640 } from '../magic-numbers.js';
import { mvTool } from '../../src/tools/mv.js';
import { runtimeRoots } from '../setup-runtime.js';
import { setup } from './tier1-support-case.js';

defineToolCases('cp and mv', setup, [
  toolCase(
    'copies files and directories, preserving mode',
    cpTool,
    {
      destination: 'b.txt',
      preserve: true,
      sources: ['a.txt'],
    },
    {
      before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
        await fixture(root, { [namedKey70]: 'alpha' });
        await fs.chmod(path.join(root, 'a.txt'), magic0o640);
      },
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect(modeBits((await fs.stat(path.join(root, 'b.txt'))).mode)).toBe(magic0o640);
      },
      file: { content: 'alpha', path: 'b.txt' },
    },
  ),
  toolCase(
    'copies directories recursively',
    cpTool,
    {
      destination: 'copy',
      recursive: true,
      sources: ['dir'],
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, {
        dir: null,
        [namedKey105]: null,
        [namedKey110]: 'x',
      }),
      file: { content: 'x', path: 'copy/sub/file' },
    },
  ),
  toolCase(
    'copies multiple sources into a directory',
    cpTool,
    { destination: 'dest', sources: ['alpha', 'bravo'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, {
        alpha: 'a',
        bravo: 'b',
        dest: null,
      }),
      exists: [
        { path: 'dest/alpha', value: true },
        { path: 'dest/bravo', value: true },
      ],
    },
  ),
  toolCase(
    'rejects directory copies without recursion and self-copy',
    cpTool,
    { destination: 'x', sources: ['dir'] },
    { before: async ({ root }): Promise<void> => await fixture(root, { dir: null }), error: 'not-file' },
  ),
  toolCase(
    'rejects a recursive copy into itself',
    cpTool,
    {
      destination: 'dir/inner',
      recursive: true,
      sources: ['dir'],
    },
    { before: async ({ root }): Promise<void> => await fixture(root, { dir: null }), error: 'invalid' },
  ),
  toolCase(
    'honors noClobber and archive symlinks',
    cpTool,
    {
      destination: 'beta',
      noClobber: true,
      sources: ['alpha'],
    },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { alpha: 'new', beta: 'old' }),
      file: { content: 'old', path: 'beta' },
    },
  ),
  toolCase(
    'preserves symlinks in archive copies',
    cpTool,
    {
      archive: true,
      destination: 'link-copy',
      sources: ['link'],
    },
    {
      before: async ({ root }): Promise<void> => {
        const outside: string = `${root}-outside`;
        runtimeRoots().push(outside);
        await fs.mkdir(outside);
        await fs.symlink(outside, path.join(root, 'link'));
      },
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.lstat(path.join(root, 'link-copy'))).isSymbolicLink()).toBe(true);
      },
    },
  ),
  toolCase(
    'moves files and directories, including multiple sources',
    mvTool,
    { destination: 'beta', sources: ['alpha'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { alpha: 'alpha' }),
      exists: [{ path: 'alpha', value: false }],
      file: { content: 'alpha', path: 'beta' },
    },
  ),
  toolCase(
    'moves multiple sources into a directory',
    mvTool,
    { destination: 'dest', sources: ['bravo', 'charlie'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, {
        bravo: 'b',
        charlie: 'c',
        dest: null,
      }),
      exists: [
        { path: 'dest/bravo', value: true },
        { path: 'dest/charlie', value: true },
      ],
    },
  ),
  toolCase(
    'renames a directory',
    mvTool,
    { destination: 'renamed', sources: ['dir'] },
    {
      before: async ({ root }): Promise<void> => await fixture(root, { dir: null }),
      exists: [{ path: 'renamed', value: true }],
    },
  ),
  toolCase(
    'refuses moving the sandbox root',
    mvTool,
    { destination: 'x', sources: ['.'] },
    'outside',
  ),
]);
