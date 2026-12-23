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
  magic4,
} from '../magic-numbers.js';
import { chownTool } from '../../src/tools/chown.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { makeSandbox } from '../helpers.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { syncTool } from '../../src/tools/sync.js';
const uid: number = process.getuid?.() ?? magic0;
const gid: number = process.getgid?.() ?? magic0;

/**
 * Creates an empty sandbox.
 *
 * @returns
 */
const setup = async function setup(): Promise<{ root: string; sb: Sandbox }> {
  return await makeSandbox('fs-batch1-owner-');
};

defineToolCases('owner and dd cases', setup, [
  toolCase(
    'changes owner and group recursively',
    chownTool,
    {
      gid,
      paths: ['dir'],
      recursive: true,
      uid,
    },
    {
      before: async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
        await fs.mkdir(path.join(root, 'dir/sub'), { recursive: true });
        await fs.writeFile(path.join(root, 'dir/a'), 'a');
        await fs.writeFile(path.join(root, 'dir/sub/b'), 'b');
      },
      check: async (result, { root }): Promise<void> => {
        const stats: Awaited<ReturnType<typeof fs.stat>> = await fs.stat(path.join(root, 'dir/sub/b'));
        expect(Number(result.result.metadata.changed)).toBeGreaterThanOrEqual(magic4);
        expect(stats.uid).toBe(uid);
        expect(stats.gid).toBe(gid);
      },
    },
  ),
  toolCase(
    'uses names and preserves the missing id',
    chownTool,
    { paths: ['file'], user: String(uid) },
    {
      before: async ({ root }): Promise<void> => {
        await fs.writeFile(path.join(root, 'file'), 'x');
      },
      metadata: { gid: null, uid },
    },
  ),
  toolCase(
    'handles symlinks without dereferencing',
    chownTool,
    {
      group: String(gid),
      noDereference: true,
      paths: ['link'],
    },
    {
      before: async ({ root }): Promise<void> => {
        await fs.writeFile(path.join(root, 'file'), 'x');
        await fs.symlink('file', path.join(root, 'link'));
      },
      check: async (result, { root }): Promise<void> => {
        expect(result).toBeDefined();
        expect((await fs.lstat(path.join(root, 'link'))).isSymbolicLink()).toBe(true);
      },
      metadata: { changed: magic1 },
    },
  ),
  toolCase(
    'rejects a missing user and group',
    chownTool,
    { paths: ['file'] },
    'invalid',
  ),
  toolCase(
    'rejects a user with a numeric uid',
    chownTool,
    {
      paths: ['file'],
      uid: magic1,
      user: 'x',
    },
    'invalid',
  ),
  toolCase(
    'rejects a group with a numeric gid',
    chownTool,
    {
      gid: magic1,
      group: 'x',
      paths: ['file'],
    },
    'invalid',
  ),
  toolCase(
    'fsyncs files and directories',
    syncTool,
    { paths: ['.', 'a'] },
    {
      before: async ({ root }): Promise<void> => {
        await fs.writeFile(path.join(root, 'a'), 'a');
      },
      metadata: { synced: magic2 },
    },
  ),
]);
