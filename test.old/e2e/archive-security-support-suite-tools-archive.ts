import * as path from 'node:path';
import type {
  Args,
  Handler,
  SuiteFixture,
} from './archive-security-support-suite-model.js';
import {
  arrayOf as arr,
  errorOf,
  stringArrayOf as sarr,
  stringOf as str,
} from '../values.js';
import { type GatedRun, runGated } from '../gated.js';
import { callFor } from './archive-security-support-suite-tools.js';
import { cpioTool } from '../../src/tools/cpio.js';
import { createInput } from './archive-security-support-ops.js';
import { expect } from 'vitest';
import type { PermissionAssertInput } from '../../src/core/permissions.js';
import { run } from './archive-security-support-gate.js';
import { resolveValue as rv } from './archive-security-support-suite-resolve.js';
import { tarTool } from '../../src/tools/tar.js';

export const preflight: Handler = async (fx, [nm, payload]) => {
  const [inp, stepAction] = arr(payload);
  const action: string = str(stepAction);
  const [spec, resolved] = callFor(fx, [nm, inp]);
  const result: GatedRun = await runGated(
    spec,
    resolved,
    fx.sb,
    (request: PermissionAssertInput): boolean => request.action === action && request.resources.includes('out/b'),
  );
  expect(errorOf(result.error).message).toBe('permission denied by test');
  const found: PermissionAssertInput | undefined = result.requests.find(
    (request: PermissionAssertInput): boolean => request.action === action && request.resources.includes('out/b'),
  );
  expect(found?.resources).toEqual(expect.arrayContaining(['out/a', 'out/b']));
};
const pathsOf = (fx: SuiteFixture, value: unknown): readonly string[] => {
  const entries: readonly unknown[] = arr(rv(fx, value), 'paths');
  return entries.map((entry: unknown): string => str(entry));
};
export const cpioNames: Handler = async (fx, args) => {
  const [arg, payload] = args;
  const [paths, text] = arr(payload);
  const archive: string = str(arg);
  const create: Readonly<Record<string, unknown>> = createInput(archive, pathsOf(fx, paths));
  await run(fx.sb, [cpioTool, create]);
  const listed: GatedRun = await runGated(
    cpioTool,
    { archive, mode: 'list' },
    fx.sb,
  );
  expect(listed.result?.stdout.toString()).toBe(str(text));
};
const tarInput = function tarInput(
  target: string,
  paths: readonly string[],
  directory: unknown,
): Record<string, unknown> {
  if (directory === null) {
    return createInput(target, paths);
  }
  return {
    archive: target,
    directory: str(directory),
    mode: 'create',
    paths,
  };
};
const listTar = async (
  fx: SuiteFixture,
  target: string,
  paths: readonly string[],
  directory: unknown,
): Promise<readonly string[]> => {
  await run(fx.sb, [tarTool, tarInput(
    target,
    paths,
    directory,
  )]);
  const listed: GatedRun = await run(fx.sb, [tarTool, { archive: target, mode: 'list' }]);
  return sarr(listed.result?.metadata.members, 'members');
};
const listAt = async function listAt(
  fx: SuiteFixture,
  query: Readonly<{
    arg: unknown;
    directory: unknown;
    paths: unknown;
  }>,
): Promise<readonly string[]> {
  return await listTar(
    fx,
    str(query.arg),
    pathsOf(fx, query.paths),
    query.directory,
  );
};

export const tarMembers: Handler = async (fx, [arg, payload]) => {
  const [paths, tail] = arr(payload);
  const [directory, expected] = arr(tail);
  const names: readonly string[] = await listAt(fx, {
    ...{ arg },
    directory,
    paths,
  });
  expect(names).toEqual(expected);
};
export const tarSelf: Handler = async (fx, [arg, payload]) => {
  const pair: readonly unknown[] = arr(payload);
  const [paths, directory] = pair;
  const names: readonly string[] = await listAt(fx, {
    arg,
    directory,
    paths,
  });
  const [first] = names;
  const base: string = path.basename(fx.root);
  expect(first).toBe(base);
  expect(names).toContain(`${base}/outside/file`);
};
export type { Args };
