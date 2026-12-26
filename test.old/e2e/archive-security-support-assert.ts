import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  EIGHT,
  NUMBER_512,
  ONE,
} from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { errorOf } from '../values.js';
import { expect } from 'vitest';
import type { GatedRun } from '../gated.js';
import { OCTAL_7777 } from '../../src/core/numbers-base.js';
import { pathExists } from '../helpers.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';

type GatedView = DeepReadonly<GatedRun>;
type RequestView = DeepReadonly<PermissionAssertInput>;
type Task = Promise<void>;

const check = (actual: unknown, expected: unknown): void => {
  expect(actual).toBe(expected);
};

/** Asserts a permission denial was recorded. */
export const denied = function denied(...params: readonly [run: GatedView]): void {
  const [run] = params;
  expect(run.error).toBeInstanceOf(Error);
  expect(errorOf(run.error).message).toBe('permission denied by test');
  expect(run.requests).toContainEqual(expect.objectContaining({ action: 'external_directory' }));
};

/** Collects requested resources for one action. */
export const requested = (run: GatedView, action: string): string[] => run.requests
  .filter((request: RequestView): boolean => request.action === action)
  .flatMap((request: RequestView): string[] => [...request.resources]);

/** Asserts an external-directory denial for one outside directory. */
export const external = (run: GatedView, outside: string): void => {
  denied(run);
  expect(requested(run, 'external_directory')).toContain(`${outside}/*`);
};

/** Asserts no request mentioned a resource. */
export const noRequest = (run: GatedView, resource: string): void => {
  const found: boolean = run.requests.some(
    (request: RequestView): boolean => request.resources.includes(resource),
  );
  if (found) {
    throw new Error('resource request was unexpected');
  }
};

/** Asserts a file's text content. */
export const file = async (target: string, content: string): Task => {
  const text: string = await fs.readFile(target, 'utf8');
  check(text, content);
};

/** Asserts whether a path is a symbolic link. */
export const link = async (target: string, value: boolean = true): Task => {
  const stats = await fs.lstat(target);
  check(stats.isSymbolicLink(), value);
};

/** Asserts a path does not exist. */
export const missing = async (target: string): Task => await expect(pathExists(target)).resolves.toBe(false);

/** Asserts a path's low twelve mode bits. */
export const mode = async (target: string, expected: number): Task => {
  const stats = await fs.stat(target);
  check(stats.mode % (OCTAL_7777 + ONE), expected);
};

/** Asserts a path's setuid/setgid mode bits. */
export const specialMode = async (...args: readonly [target: string, expected: number]): Task => {
  const [target, expected] = args;
  const stats = await fs.stat(target);
  const bits: number = Math.floor(stats.mode / NUMBER_512) % EIGHT * NUMBER_512;
  check(bits, expected);
};

type FileAtInput = Readonly<Record<'content' | 'name' | 'root', string>>;

/** Asserts the text content of a path below a root. */
export const fileAt = async (input: FileAtInput): Promise<void> => {
  await file(path.join(input.root, input.name), input.content);
};
