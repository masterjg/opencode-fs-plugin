import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  magic0o644,
  magic0o777,
  magic1,
} from '../magic-numbers.js';
import type { ResolvedTarget, Sandbox } from '../../src/core/sandbox.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { makeSandbox } from '../helpers.js';
import { materializeArchiveEntry } from '../../src/core/archive-util.js';
import { NO_VALUE } from '../../src/core/absent.js';
import { openEntry } from '../../src/tools/zip-entry.js';
import { PermissionGate } from '../../src/core/permissions.js';
import { requireToolInput } from '../../src/core/archive-common.js';
import type { RunContext } from '../../src/core/types.js';

/**
 * Builds a minimal run context for archive materialization.
 *
 * @param sb - Sandbox used by the permission gate.
 * @returns A run context with only the signal required by these calls.
 */
const makeContext = function makeContext(sb: DeepReadonly<Sandbox>): RunContext {
  const gate: PermissionGate = new PermissionGate(
    {
      agent: 'worker',
      id: 'call_test',
      messageID: 'msg_test',
      sessionID: 'ses_test',
    },
    'fs_pipe',
    (full: string): string => sb.resource(full),
    async (): Promise<void> => await Promise.resolve(),
  );
  return {
    commandEnvFiles: [],
    commandEnvVars: {},
    commandPaths: [],
    concurrency: magic1,
    permission: gate,
    permissionFor: (): PermissionGate => gate,
    sandbox: sb,
    signal: new AbortController().signal,
    tmpdir: '/tmp/opencode',
  };
};

/**
 * Creates an empty sandbox and returns its root.
 *
 * @returns Sandbox root.
 */
const emptyRoot = async function emptyRoot(): Promise<string> {
  return (await makeSandbox('fs-archive-util-')).root;
};

/**
 * Builds one resolved target.
 *
 * @param root - Sandbox root.
 * @param name - Entry name.
 * @returns A resolved target.
 */
const target = function target(root: string, name: string): ResolvedTarget {
  const full: string = path.join(root, name);
  return {
    full,
    outside: false,
    realAncestor: root,
    requested: name,
  };
};

const emptyFileCase = async (): Promise<void> => {
  const { root, sb }: { root: string; sb: Sandbox } = await makeSandbox('fs-archive-util-');
  const full: string = path.join(root, 'file');
  await materializeArchiveEntry(makeContext(sb), {
    kind: 'file',
    mode: magic0o644,
    target: target(root, 'file'),
  });
  expect(await fs.readFile(full, 'utf8')).toBe('');
};

const emptySymlinkCase = async (): Promise<void> => {
  const { sb }: { root: string; sb: Sandbox } = await makeSandbox('fs-archive-util-');
  await expect(
    materializeArchiveEntry(makeContext(sb), {
      kind: 'symlink',
      mode: magic0o777,
      target: target(await emptyRoot(), 'link'),
    }),
  ).rejects.toThrow();
};

const inlineInputCase = async (): Promise<void> => {
  await expect(requireToolInput({ input: magic1 }, {})).rejects.toMatchObject({ code: 'invalid' });
  const invalid: unknown = {};
  await expect(Reflect.apply(
    openEntry,
    NO_VALUE,
    [invalid, invalid],
  )).rejects.toMatchObject({ code: 'archive' });
};

describe('archive materialization', (): void => {
  it('writes an empty file when no payload is supplied', emptyFileCase);
  it('rejects an empty symlink target', emptySymlinkCase);
  it('rejects non-string inline input and invalid ZIP entries', inlineInputCase);
});
