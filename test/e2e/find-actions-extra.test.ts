import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  defineToolCases,
  toolCase,
} from '../cases.js';
import { expectRequested, setup } from './find-actions-support.js';
import {
  magic0,
  magic1,
  magic3,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { findTool } from '../../src/tools/find.js';
import type { RunSpecResult } from '../helpers.js';
import { runtimeEnv } from '../setup-runtime.js';
import { stringArrayOf } from '../values.js';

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
