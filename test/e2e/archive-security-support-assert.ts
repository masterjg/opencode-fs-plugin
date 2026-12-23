import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  magic0o1000,
  magic0o7777,
  magic1,
  magic8,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { errorOf } from '../values.js';
import { expect } from 'vitest';
import type { GatedRun } from '../gated.js';
import { pathExists } from '../helpers.js';
import type { PermissionAssertInput } from '../../src/core/permissions.js';

type GatedView = DeepReadonly<GatedRun>;
type RequestView = DeepReadonly<PermissionAssertInput>;
type ModeEntry = readonly [string, number];
type ModeEntries = readonly ModeEntry[];
type Task = Promise<void>;

/** Asserts a permission denial was recorded. */
export const denied = (run: GatedView): void => {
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
  const absent: boolean = run.requests.every((request: RequestView): boolean => !request.resources.includes(resource));
  expect(absent).toBe(true);
};

/** Asserts a file's text content. */
export const file = async (target: string, content: string): Task => {
  expect(await fs.readFile(target, 'utf8')).toBe(content);
};

/** Asserts whether a path is a symbolic link. */
export const link = async (target: string, value: boolean = true): Task => {
  expect((await fs.lstat(target)).isSymbolicLink()).toBe(value);
};

/** Asserts a path does not exist. */
export const missing = async (target: string): Task => expect(await pathExists(target)).toBe(false);

/** Asserts a path's low twelve mode bits. */
export const mode = async (target: string, expected: number): Task => {
  const raw: number = (await fs.stat(target)).mode;
  expect(raw % (magic0o7777 + magic1)).toBe(expected);
};

/** Asserts a path's setuid/setgid mode bits. */
export const specialMode = async function specialMode(target: string, expected: number): Task {
  const bits: number = Math.floor((await fs.stat(target)).mode / magic0o1000) % magic8 * magic0o1000;
  expect(bits).toBe(expected);
};

type ModesRunner = (
  root: string,
  directory: string,
  entries: ModeEntries,
) => Task;

/** Asserts modes for several entries below a directory. */
export const modes: ModesRunner = async (root: string, directory: string, entries: ModeEntries): Task => {
  await eachSequential(entries, async ([name, value]): Task => {
    await mode(path.join(
      root,
      directory,
      name,
    ), value);
  });
};
