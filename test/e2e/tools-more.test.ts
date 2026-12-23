import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { defineToolCases, toolCase } from '../cases.js';
import { makeSandbox } from '../helpers.js';
import { rmdirTool } from '../../src/tools/rmdir.js';
import { rmTool } from '../../src/tools/rm.js';

/**
 * Creates an empty sandbox.
 *
 * @returns
 */
const setup = async (): Promise<Awaited<ReturnType<typeof makeSandbox>>> => await makeSandbox();

defineToolCases('directory removal tool cases', setup, [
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
