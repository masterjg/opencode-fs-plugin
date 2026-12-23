import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  walkAll,
  type WalkEntry,
  type WalkOptions,
} from '../../src/core/fsutil.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';
import { errorOf } from '../values.js';
import { execFile } from 'node:child_process';
import { expect } from 'vitest';
import { FsError } from '../../src/core/errors.js';
import { makeRoot } from '../helpers.js';
import { runtimeRoots } from '../setup-runtime.js';

/** One tool invocation used by the fixture helpers. */
export type Case = readonly [name: string, run: (root: string) => Promise<void>];

/** One named group of cases. */
export interface Group {
  readonly cases: readonly Case[];
  readonly name: string;
}

/**
 * Runs an executable and captures its output.
 *
 * @param file - Executable name.
 * @param args - Arguments.
 * @returns Captured stdout and stderr.
 */
export const execFileAsync = async (
  file: string,
  args: readonly string[],
): Promise<{ stderr: string; stdout: string }> => {
  const deferred: PromiseWithResolvers<{ stderr: string; stdout: string }> = Promise.withResolvers<{
    stderr: string;
    stdout: string;
  }>();
  execFile(file, [...args], (error: unknown, stdout: string, stderr: string): void => {
    if (error === null) {
      deferred.resolve({ stderr, stdout });
    } else {
      deferred.reject(errorOf(error));
    }
  });
  return await deferred.promise;
};

/**
 * Narrows case rows to the shared case shape.
 *
 * @param rows - Case rows.
 * @returns The rows.
 */
export const caseRows = (rows: readonly Case[]): readonly Case[] => rows;

/**
 * Creates a file tree below a root from relative path to contents.
 *
 * @param root - Sandbox root.
 * @param entries - Relative paths and contents.
 */
export const seed = async (root: string, entries: Readonly<Record<string, string>>): Promise<void> => {
  await eachSequential(Object.entries(entries), async ([relative, contents]): Promise<void> => {
    const target: string = path.join(root, relative);
    await fs.mkdir(path.dirname(target), { recursive: true });
    await fs.writeFile(target, contents);
  });
};

/**
 * Creates a symbolic link below a root.
 *
 * @param root - Sandbox root.
 * @param relative - Link path relative to the root.
 * @param target - Symlink target.
 */
export const makeLink = async (root: string, relative: string, target: string): Promise<void> => {
  await fs.symlink(target, path.join(root, relative));
};

/**
 * Returns the entry names of a walk.
 *
 * @param root - Walk root.
 * @param options - Walk options.
 * @returns Entry names.
 */
export const names = async function names(root: string, options: DeepReadonly<WalkOptions> = {}): Promise<string[]> {
  const entries: readonly WalkEntry[] = await walkAll(root, options);
  return entries.map((entry: DeepReadonly<WalkEntry>): string => entry.name);
};

/**
 * Walks hidden entries recursively at a chosen concurrency.
 *
 * @param root - Walk root.
 * @param concurrency - Concurrency limit.
 * @returns Walk entries.
 */
export const hiddenEntries = async function hiddenEntries(root: string, concurrency: number): Promise<WalkEntry[]> {
  return await walkAll(root, {
    concurrency,
    includeHidden: true,
    recursive: true,
  });
};

/**
 * Maps walk entries to their paths.
 *
 * @param entries - Walk entries.
 * @returns Entry paths.
 */
export const entryPaths = function entryPaths(entries: DeepReadonly<readonly WalkEntry[]>): string[] {
  return entries.map((entry: DeepReadonly<WalkEntry>): string => entry.path);
};

/**
 * Asserts the presence and absence sets of several walk options.
 *
 * @param root - Walk root.
 * @param cases - Expected presence and absence lists.
 */
export const expectWalks = async function expectWalks(
  root: string,
  cases: DeepReadonly<readonly (readonly [
    WalkOptions,
    readonly string[],
    readonly string[],
  ])[]>,
): Promise<void> {
  await eachSequential(cases, async ([
    options,
    present,
    absent,
  ]): Promise<void> => {
    const walked: string[] = await names(root, options);
    for (const entry of present) {
      expect(walked).toContain(entry);
    }
    for (const entry of absent) {
      expect(walked).not.toContain(entry);
    }
  });
};

/**
 * Asserts that an operation rejects with a stable fs error code.
 *
 * @param operation - Pending operation.
 * @param code - Expected error code.
 */
export const expectCode = async (operation: DeepReadonly<Promise<unknown>>, code: string): Promise<void> => {
  const failure: unknown = await operation.catch((error: unknown): unknown => error);
  expect(failure).toMatchObject({ code });
};

/**
 * Asserts that an operation rejects with an aborted signal.
 *
 * @param start - Operation factory.
 */
export const expectInterrupted = async (
  start: (signal: DeepReadonly<AbortSignal>) => Promise<unknown>,
): Promise<void> => {
  await expectCode(start(AbortSignal.abort()), 'interrupted');
};

/**
 * Asserts that every operation rejects with an `FsError`.
 *
 * @param operations - Pending operations.
 */
export const expectFsError = async (...operations: DeepReadonly<readonly Promise<unknown>[]>): Promise<void> => {
  await eachSequential(operations, async (operation): Promise<void> => {
    await expect(operation).rejects.toBeInstanceOf(FsError);
  });
};

/**
 * Creates a tracked root and runs one case against it.
 *
 * @param run - Case body.
 */
export const runCase = async (run: (fixtureRoot: string) => Promise<void>): Promise<void> => {
  const root: string = await makeRoot();
  runtimeRoots().push(root);
  await run(root);
};
