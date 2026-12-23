import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  kindOf,
  type MutationContext,
  read,
} from './fs-mutation-support-fixtures.js';
import { runSpec, type RunSpecResult } from '../helpers.js';
import type { AnySpec } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { expect } from 'vitest';
import type { Sandbox } from '../../src/core/sandbox.js';

/** Asserts that files below a root kept their content. */
export const sameContents = function sameContents(
  entries: Readonly<Record<string, string>>,
): (context: DeepReadonly<MutationContext>) => Promise<void> {
  return async ({ root }: DeepReadonly<MutationContext>): Promise<void> => {
    await eachSequential(Object.entries(entries), async ([name, content]): Promise<void> => {
      expect(await read(root, name)).toBe(content);
    });
  };
};

/** Verifies a symlink target below the sandbox root. */
export const symlinkTarget = function symlinkTarget(
  name: string,
  target: string,
): (context: DeepReadonly<MutationContext>) => Promise<void> {
  return async ({ root }: DeepReadonly<MutationContext>): Promise<void> => {
    expect(await fs.readlink(path.join(root, name))).toBe(target);
  };
};

/** Verifies a kept referent and its untouched symlink. */
export const intactReferent = async function intactReferent({ root }: DeepReadonly<MutationContext>): Promise<void> {
  expect(await read(root, 'target')).toBe('keep');
  expect(await kindOf(root, 'target')).toBe('file');
  expect(await kindOf(root, 'link')).toBe('symlink');
};

/** Verifies that the outside victim and the inside source both survived. */
export const victimSurvives = async function victimSurvives({
  root,
  outside,
}: DeepReadonly<MutationContext>): Promise<void> {
  expect([await read(outside, 'victim'), await read(root, 'src/a')]).toEqual(['outside', 'inside']);
};

/** Asserts that a recorded permission request was made. */
export const expectRequested = function expectRequested<I>(
  result: DeepReadonly<RunSpecResult<I>>,
  action: string,
  resources: readonly unknown[],
): void {
  expect(result.requests).toContainEqual(expect.objectContaining({ action, resources }));
};

/** Asserts that a tool run is rejected by the mocked permission gate. */
export const expectDenied = async function expectDenied(
  sb: DeepReadonly<Sandbox>,
  spec: DeepReadonly<AnySpec>,
  input: unknown,
): Promise<void> {
  await expect(runSpec(
    spec,
    input,
    sb,
    { deny: true },
  )).rejects.toThrow('permission denied by test');
};
