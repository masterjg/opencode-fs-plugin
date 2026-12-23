import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  defineToolCases,
  toolCase,
} from '../cases.js';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  magic0,
  magic1,
  magic3,
} from '../magic-numbers.js';
import {
  makeRoot,
  pathExists,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import { runtimeEnv, runtimeRoots } from '../setup-runtime.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { findTool } from '../../src/tools/find.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import { Sandbox } from '../../src/core/sandbox.js';
import { stringArrayOf } from '../values.js';

/**
 * Creates a sandbox with the find action fixture tree.
 *
 * @returns The shared fixture context.
 */
const setup = async function setup(): Promise<CaseContext> {
  const root: string = await makeRoot('fs-find-actions-');
  const dir: string = path.join(root, 'dir');
  runtimeRoots().push(root);
  await fs.mkdir(path.join(dir, 'sub'), { recursive: true });
  await fs.writeFile(path.join(dir, 'a.txt'), 'a\n');
  await fs.writeFile(path.join(dir, 'b.txt'), 'b\n');
  await fs.writeFile(path.join(dir, 'c.log'), 'c\n');
  await fs.writeFile(path.join(
    dir,
    'sub',
    'nested.txt',
  ), 'nested\n');
  return { root, sb: await Sandbox.create(root) };
};

/**
 * Asserts that a run requested a permission action.
 *
 * @param result - Completed run with recorded requests.
 * @param action - Expected permission action.
 */
const expectRequested = function expectRequested(result: DeepReadonly<RunSpecResult<never>>, action: string): void {
  expect(result.requests.some((request: PermissionAssertInput): boolean => request.action === action)).toBe(true);
};

describe('find actions', (): void => {
  it('requires recursive for a matched directory', async (): Promise<void> => {
    const { root, sb }: CaseContext = await setup();
    const pending: Promise<RunSpecResult<unknown>> = runSpec(
      findTool,
      {
        action: 'delete',
        name: 'sub',
        paths: ['dir'],
      },
      sb,
    );
    await expect(pending).rejects.toMatchObject({ code: 'not-file' });
    expect(await pathExists(path.join(
      root,
      'dir',
      'sub',
    ))).toBe(true);
  });
});

defineToolCases('find actions', setup, [
  toolCase(
    'deletes matching files and asserts fs_rm',
    findTool,
    {
      action: 'delete',
      name: '*.txt',
      paths: ['dir'],
    },
    {
      check: (result: DeepReadonly<RunSpecResult<never>>): void => {
        expect(
          stringArrayOf(result.result.metadata.removed, 'removed')
            .map((entry: string): string => path.basename(entry))
            .sort(),
        ).toEqual([
          'a.txt',
          'b.txt',
          'nested.txt',
        ]);
        expectRequested(result, 'fs_rm');
      },
      exists: [
        { path: 'dir/a.txt', value: false },
        { path: 'dir/sub/nested.txt', value: false },
        { path: 'dir/c.log', value: true },
      ],
      metadata: { action: 'delete', found: magic3 },
    },
  ),
  toolCase(
    'deletes a matched directory recursively',
    findTool,
    {
      action: 'delete',
      name: 'sub',
      paths: ['dir'],
      recursive: true,
    },
    {
      exists: [{ path: 'dir/sub', value: false }],
      metadata: { action: 'delete', found: magic1 },
    },
  ),
  toolCase(
    'never deletes the starting directory itself',
    findTool,
    {
      action: 'delete',
      paths: ['dir'],
      recursive: true,
    },
    {
      check: async (result: DeepReadonly<RunSpecResult<never>>, { root }: DeepReadonly<CaseContext>): Promise<void> => {
        expect(result).toBeDefined();
        expect(await fs.readdir(path.join(root, 'dir'))).toEqual([]);
      },
      exists: [{ path: 'dir', value: true }],
      metadata: { action: 'delete' },
    },
  ),
  toolCase(
    'can delete a starting file',
    findTool,
    {
      action: 'delete',
      name: 'single.txt',
      paths: ['single.txt'],
    },
    {
      before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
        await fs.writeFile(path.join(root, 'single.txt'), 'one\n');
      },
      exists: [{ path: 'single.txt', value: false }],
    },
  ),
  toolCase(
    'returns empty success when nothing matches: delete',
    findTool,
    {
      action: 'delete',
      name: 'none',
      paths: ['dir'],
    },
    {
      metadata: {
        action: 'delete',
        found: magic0,
        removed: [],
      },
    },
  ),
  toolCase(
    'returns empty success when nothing matches: trash',
    findTool,
    {
      action: 'trash',
      name: 'none',
      paths: ['dir'],
    },
    {
      metadata: {
        action: 'trash',
        found: magic0,
        trashed: [],
      },
    },
  ),
  toolCase(
    'rejects incompatible action combinations: delete with printf',
    findTool,
    {
      action: 'delete',
      paths: ['dir'],
      printf: '%p\n',
    },
    'invalid',
  ),
  toolCase(
    'rejects incompatible action combinations: delete with print0',
    findTool,
    {
      action: 'delete',
      paths: ['dir'],
      print0: true,
    },
    'invalid',
  ),
  toolCase(
    'rejects incompatible action combinations: recursive without an action',
    findTool,
    { paths: ['dir'], recursive: true },
    'invalid',
  ),
  toolCase(
    'trashes matching files and asserts fs_trash',
    findTool,
    {
      action: 'trash',
      name: 'a.txt',
      paths: ['dir'],
    },
    {
      before: ({ root }: DeepReadonly<CaseContext>): void => {
        runtimeEnv().XDG_DATA_HOME = path.join(root, 'data');
      },
      check: async (result: DeepReadonly<RunSpecResult<never>>, { root }: DeepReadonly<CaseContext>): Promise<void> => {
        expectRequested(result, 'fs_trash');
        expect(await fs.readdir(path.join(root, 'data/Trash/files'))).toEqual(['a.txt']);
        expect(
          stringArrayOf(result.result.metadata.trashed, 'trashed').map((entry: string): string => path.basename(entry)),
        ).toEqual(['a.txt']);
      },
      exists: [{ path: 'dir/a.txt', value: false }],
      metadata: { action: 'trash', found: magic1 },
    },
  ),
]);
