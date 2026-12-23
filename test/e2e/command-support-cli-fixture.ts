import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  magic0,
  magic0o755,
  magic4,
  magic5,
} from '../magic-numbers.js';
import {
  makeOutside,
  makeRoot,
  pathExists,
  type RunSpecResult,
} from '../helpers.js';
import { runtimeEnv, runtimeRoots } from '../setup-runtime.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { EnvFileSource } from '../../src/core/env-file.js';
import { errorOf } from '../values.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { resolveCommandPaths } from '../../src/tools/command.js';

/** A captured callback failure. */
export interface Failure {
  readonly error: unknown;
  readonly message: string;
}

/**
 * Asserts that a value does not appear in result metadata.
 *
 * @param result - Completed command run.
 * @param secret - Text that must stay out of metadata.
 */
export const expectMetadataClean = function expectMetadataClean(
  result: DeepReadonly<RunSpecResult<unknown>>,
  secret: string,
): void {
  expect(JSON.stringify(result.result.metadata)).not.toContain(secret);
};

/**
 * Writes a file, creating parent directories.
 *
 * @param file - Target path.
 * @param content - File content, or the script body when `executable` is set.
 * @param executable - Whether to prepend a Node shebang and mark the file 0o755.
 * @returns The written path.
 */
export const writeFileAt = async function writeFileAt(
  file: string,
  content: DeepReadonly<string | Buffer>,
  executable = false,
): Promise<string> {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const body: string = typeof content === 'string' ? content : content.toString();
  await fs.writeFile(file, executable ? `#!${process.execPath}\n${body}\n` : body);
  if (executable) {
    await fs.chmod(file, magic0o755);
  }
  return file;
};

/**
 * Creates an outside directory containing one file.
 *
 * @param name - File name.
 * @param content - Initial file content.
 * @returns The outside directory and the file path.
 */
export const makeOutsideFile = async function makeOutsideFile(
  name: string,
  content: string,
): Promise<{ dir: string; file: string }> {
  const { dir }: { dir: string } = await makeOutside();
  runtimeRoots().push(dir);
  return { dir, file: await writeFileAt(path.join(dir, name), content) };
};

/**
 * Resolves command paths against a project root with the test concurrency.
 *
 * @param root - Project root.
 * @param value - Candidate option value.
 * @returns The resolved canonical paths.
 */
export const resolvePaths = async function resolvePaths(root: string, value: unknown): Promise<string[]> {
  return await resolveCommandPaths(
    value,
    root,
    magic4,
  );
};

/**
 * Applies environment entries in order.
 *
 * @param entries - Name/value pairs; `undefined` deletes the name.
 */
const applyEnv = function applyEnv(entries: DeepReadonly<Iterable<readonly [string, string | undefined]>>): void {
  const env: NodeJS.ProcessEnv = runtimeEnv();
  for (const [name, value] of entries) {
    if (value === NO_VALUE) {
      Reflect.deleteProperty(env, name);
    } else {
      env[name] = value;
    }
  }
};

/**
 * Applies environment overrides for the duration of a callback.
 *
 * @param overrides - Entries to set; `undefined` deletes the name.
 * @param run - Callback run while the overrides are active.
 * @returns The callback result.
 */
export const withEnv = async function withEnv<T>(
  overrides: Readonly<Record<string, string | undefined>>,
  run: () => Promise<T>,
): Promise<T> {
  const saved: (readonly [string, string | undefined])[] = Object.keys(overrides).map(
    (name: string): [string, string | undefined] => [name, runtimeEnv()[name]],
  );
  applyEnv(Object.entries(overrides));
  try {
    return await run();
  } finally {
    applyEnv(saved);
  }
};

/**
 * Creates a real temporary command directory.
 *
 * @param prefix - Temporary directory prefix.
 * @returns The canonical directory path.
 */
export const makeCommandPath = async function makeCommandPath(prefix: string): Promise<string> {
  const dir: string = await makeRoot(prefix);
  runtimeRoots().push(dir);
  return await fs.realpath(dir);
};

/**
 * Builds an env-file source descriptor.
 *
 * @param file - File path.
 * @param index - Position in the configured list.
 * @returns The source descriptor.
 */
export const source = function source(file: string, index = magic0): EnvFileSource {
  return { index, path: file };
};

/**
 * Builds a script body that writes a marker file.
 *
 * @param marker - Marker file path.
 * @returns The script body.
 */
export const markerScript = function markerScript(marker: string): string {
  return `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "ran")`;
};

/**
 * Waits for a delay without blocking the event loop.
 *
 * @param ms - Delay in milliseconds.
 * @returns A promise resolved after the delay.
 */
export const delay = async function delay(ms: number): Promise<void> {
  await new Promise<void>((resolve): void => {
    setTimeout((): void => {
      resolve();
    }, ms);
  });
};

/**
 * Waits until a path exists.
 *
 * @param file - Path to poll.
 * @returns A promise resolved once the path exists.
 */
export const waitForFile = async function waitForFile(file: string): Promise<void> {
  if (await pathExists(file)) {
    return;
  }
  await delay(magic5);
  await waitForFile(file);
};

/**
 * Creates a stdin stream that aborts the controller before yielding.
 *
 * @param controller - Controller to abort.
 * @returns The async stdin stream.
 */
export const abortingStream = async function *abortingStream(
  controller: DeepReadonly<AbortController>,
): AsyncGenerator<Buffer> {
  await Promise.resolve();
  controller.abort();
  yield Buffer.from('x');
};

/**
 * Captures the message and error thrown by a callback.
 *
 * @param run - Callback under test.
 * @returns The error message and thrown value, or empty values when it did not throw.
 */
export const failure = async function failure(run: () => unknown): Promise<Failure> {
  try {
    await run();
    return { error: NO_VALUE, message: '' };
  } catch (error: unknown) {
    return { error, message: errorOf(error).message };
  }
};
