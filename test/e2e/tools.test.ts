import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { defineToolCases, toolCase } from '../cases.js';
import {
  magic0,
  magic0o1000,
  magic0o700,
  magic1,
} from '../magic-numbers.js';
import { makeSandbox, type RunSpecResult } from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mkdirTool } from '../../src/tools/mkdir.js';
import { rmdirTool } from '../../src/tools/rmdir.js';
import { rmTool } from '../../src/tools/rm.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/**
 * Creates an empty sandbox.
 *
 * @returns
 */
const setup = async (): Promise<{ root: string; sb: Sandbox }> => await makeSandbox();

defineToolCases('directory tool cases', setup, [
  toolCase(
    'mkdir creates a directory and defaults to non-recursive',
    mkdirTool,
    { path: 'one' },
    { exists: [{ path: 'one', value: true }] },
  ),
  toolCase(
    'mkdir refuses missing parents without parents: true',
    mkdirTool,
    { path: 'a/b' },
    'not-found',
  ),
  toolCase(
    'mkdir creates parents, applies mode and reports verbose output',
    mkdirTool,
    {
      mode: '700',
      parents: true,
      path: 'a/b',
      verbose: true,
    },
    {
      check: async (result: DeepReadonly<RunSpecResult<never>>, { root }): Promise<void> => {
        expect(result).toBeDefined();
        const stats: Awaited<ReturnType<typeof fs.stat>> = await fs.stat(path.join(root, 'a/b'));
        expect(stats.mode % magic0o1000).toBe(magic0o700);
      },
      stdoutContains: 'Directory created',
    },
  ),
  toolCase(
    'mkdir treats existing directories as a no-op with parents',
    mkdirTool,
    { parents: true, path: 'one' },
    {
      before: async ({ root }): Promise<void> => {
        await fs.mkdir(path.join(root, 'one'));
      },
      metadata: { created: false },
    },
  ),
  toolCase(
    'mkdir rejects existing files',
    mkdirTool,
    { path: 'file' },
    {
      before: async ({ root }): Promise<void> => {
        await fs.writeFile(path.join(root, 'file'), 'x');
      },
      error: 'exists',
    },
  ),
  toolCase(
    'mkdir rejects existing directories without parents',
    mkdirTool,
    { path: 'dir' },
    {
      before: async ({ root }): Promise<void> => {
        await fs.mkdir(path.join(root, 'dir'));
      },
      error: 'exists',
    },
  ),
  toolCase(
    'mkdir asks for permission before creating',
    mkdirTool,
    { path: 'one' },
    {
      check: (result): void => {
        expect(result.requests).toHaveLength(magic1);
        expect(result.requests[magic0]).toMatchObject({ action: 'fs_mkdir', resources: ['one'] });
      },
    },
  ),
  toolCase(
    'rmdir removes empty directories and reports verbose output',
    rmdirTool,
    { paths: ['empty'], verbose: true },
    {
      before: async ({ root }): Promise<void> => {
        await fs.mkdir(path.join(root, 'empty'));
      },
      exists: [{ path: 'empty', value: false }],
      stdoutContains: 'Directory removed',
    },
  ),
  toolCase(
    'rmdir rejects files',
    rmdirTool,
    { paths: ['file'] },
    {
      before: async ({ root }): Promise<void> => {
        await fs.writeFile(path.join(root, 'file'), 'x');
      },
      error: 'not-directory',
    },
  ),
  toolCase(
    'rmdir rejects symlinks',
    rmdirTool,
    { paths: ['link'] },
    {
      before: async ({ root }): Promise<void> => {
        await fs.writeFile(path.join(root, 'file'), 'x');
        await fs.symlink(path.join(root, 'file'), path.join(root, 'link'));
      },
      error: 'not-directory',
    },
  ),
  toolCase(
    'rmdir rejects non-empty directories',
    rmdirTool,
    { paths: ['full'] },
    {
      before: async ({ root }): Promise<void> => {
        await fs.mkdir(path.join(root, 'full'));
        await fs.writeFile(path.join(root, 'full/file'), 'x');
      },
      error: 'not-empty',
    },
  ),
  toolCase(
    'rmdir ignores non-empty directories when asked',
    rmdirTool,
    { ignoreNonEmpty: true, paths: ['full'] },
    {
      before: async ({ root }): Promise<void> => {
        await fs.mkdir(path.join(root, 'full'));
        await fs.writeFile(path.join(root, 'full/file'), 'x');
      },
      metadata: { removed: [] },
    },
  ),
  toolCase(
    'rmdir removes parents up to the sandbox root',
    rmdirTool,
    { parents: true, paths: ['a/b/c'] },
    {
      before: async ({ root }): Promise<void> => {
        await fs.mkdir(path.join(root, 'a/b/c'), { recursive: true });
      },
      exists: [{ path: 'a', value: false }],
      metadata: { removed: [
        'a/b/c',
        'a/b',
        'a',
      ] },
    },
  ),
  toolCase(
    'rmdir stops parent removal at a non-empty parent',
    rmdirTool,
    { parents: true, paths: ['a/b'] },
    {
      before: async ({ root }): Promise<void> => {
        await fs.mkdir(path.join(root, 'a/b'), { recursive: true });
        await fs.writeFile(path.join(root, 'a/keep'), 'x');
      },
      metadata: { removed: ['a/b'] },
    },
  ),
  toolCase(
    'rm removes files and symlinks without touching link targets',
    rmTool,
    { paths: ['file', 'link'], verbose: true },
    {
      before: async ({ root }): Promise<void> => {
        await fs.writeFile(path.join(root, 'target'), 'x');
        await fs.writeFile(path.join(root, 'file'), 'x');
        await fs.symlink(path.join(root, 'target'), path.join(root, 'link'));
      },
      exists: [
        { path: 'file', value: false },
        { path: 'link', value: false },
        { path: 'target', value: true },
      ],
    },
  ),
  toolCase(
    'rm requires recursion for directories',
    rmTool,
    { paths: ['dir'] },
    {
      before: async ({ root }): Promise<void> => {
        await fs.mkdir(path.join(root, 'dir'));
      },
      error: 'not-file',
    },
  ),
  toolCase(
    'rm removes empty directories with dir',
    rmTool,
    { dir: true, paths: ['dir'] },
    {
      before: async ({ root }): Promise<void> => {
        await fs.mkdir(path.join(root, 'dir'));
      },
      exists: [{ path: 'dir', value: false }],
    },
  ),
  toolCase(
    'rm removes directory trees recursively',
    rmTool,
    { paths: ['tree'], recursive: true },
    {
      before: async ({ root }): Promise<void> => {
        await fs.mkdir(path.join(root, 'tree/nested'), { recursive: true });
        await fs.writeFile(path.join(root, 'tree/nested/file'), 'x');
      },
      exists: [{ path: 'tree', value: false }],
    },
  ),
  toolCase(
    'rm ignores missing paths with force',
    rmTool,
    { force: true, paths: ['missing'] },
    { metadata: { removed: [] } },
  ),
  toolCase(
    'rm suppresses verbose output',
    rmTool,
    { paths: ['file'], verbose: false },
    {
      before: async ({ root }): Promise<void> => {
        await fs.writeFile(path.join(root, 'file'), 'x');
      },
      exists: [{ path: 'file', value: false }],
      stdoutEquals: '',
    },
  ),
  toolCase(
    'rm reports missing paths without force',
    rmTool,
    { paths: ['missing'] },
    'not-found',
  ),
  toolCase(
    'rm blocks the sandbox root even with force',
    rmTool,
    {
      force: true,
      paths: ['.'],
      recursive: true,
    },
    'outside',
  ),
]);
