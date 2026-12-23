import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { makeRoot, type RunSpecResult } from '../helpers.js';
import type {
  CaseContext,
} from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import { runtimeRoots } from '../setup-runtime.js';
import { Sandbox } from '../../src/core/sandbox.js';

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
export const expectRequested = function expectRequested(
  result: DeepReadonly<RunSpecResult<never>>,
  action: string,
): void {
  expect(result.requests.some((request: PermissionAssertInput): boolean => request.action === action)).toBe(true);
};

export { setup };

