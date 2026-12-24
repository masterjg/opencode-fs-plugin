import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  errorOf,
  jsonOf,
  stringOf,
  withProperty,
} from '../values.js';
import {
  FIVE,
  FOUR,
  ZERO,
} from '../../src/core/numbers.js';
import {
  makeOutside,
  makeRoot,
  pathExists,
  type RunSpecResult,
} from '../helpers.js';
import { parsed, runProbe } from './command-support-cli-runner.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { EnvFileSource } from '../../src/core/env-file.js';
import { expect } from 'vitest';
import { NO_VALUE } from '../../src/core/absent.js';
import { OCTAL_755 } from '../../src/core/numbers-base.js';
import { resolveCommandPaths } from '../../src/tools/command.js';
import { runtimeRoots } from '../setup-runtime.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { withEnv } from './command-support-cli-env.js';

/** Proxy environment variables that procage owns in the child. */
export const BASE_PROXY_ENV: Readonly<Record<string, string>> = {
  ...{ ...withProperty('FS_EXEC_TEST_CANARY', 'must-not-reach-the-child') },
  ...{
    ...withProperty('HTTPS_PROXY', 'http://proxy.example:8443'),
    ...withProperty('https_proxy', 'http://proxy.example:8443'),
  },
  ...{ ...withProperty('npm_config_proxy', 'http://proxy.example:8443') },
};

/** Read-only view of a finished run. */
export type RunView = DeepReadonly<RunSpecResult<unknown>>;

/** A captured callback failure. */
export interface Failure {
  readonly error: unknown;
  readonly message: string;
}

/** Asserts that a value does not appear in result metadata. */
export const expectMetadataClean = (
  result: RunView,
  secret: string,
): void => {
  expect(JSON.stringify(result.result.metadata)).not.toContain(secret);
};

/** Writes a file, creating parent directories. */
export const writeFileAt = async (
  file: string,
  content: DeepReadonly<string | Buffer>,
  executable = false,
): Promise<string> => {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const body: string = typeof content === 'string' ? content : content.toString();
  await fs.writeFile(file, executable ? `#!${process.execPath}\n${body}\n` : body);
  if (executable) {
    const mode: number = OCTAL_755;
    await fs.chmod(file, mode);
  }
  return file;
};

/** Writes an executable command probe script into a directory. */
export const writeProbeFile = async (
  ...args: readonly [dir: string, body: string]
): Promise<string> => {
  const [dir, body] = args;
  const probe: string = path.join(dir, 'fs-command-probe');
  const written: string = await writeFileAt(
    probe,
    body,
    true,
  );
  return written;
};

/** Creates an outside directory containing one file. */
export const makeOutsideFile = async (
  name: string,
  content: string,
): Promise<{ dir: string; file: string }> => {
  const made: { dir: string } = await makeOutside();
  runtimeRoots().push(made.dir);
  const pathInDir: string = path.join(made.dir, name);
  const file: string = await writeFileAt(pathInDir, content);
  return { dir: made.dir, file };
};

/** Resolves command paths against a project root with the test concurrency. */
export const resolvePaths = async function resolvePaths(root: string, value: unknown): Promise<string[]> {
  return await resolveCommandPaths(
    value,
    root,
    FOUR,
  );
};

export { withEnv };

/** Creates a real temporary command directory. */
export const makeCommandPath = async function makeCommandPath(prefix: string): Promise<string> {
  const dir: string = await makeRoot(prefix);
  runtimeRoots().push(dir);
  return await fs.realpath(dir);
};

/** Builds an env-file source descriptor. */
export const source = function source(file: string, index: number = ZERO): EnvFileSource {
  return { index, path: file };
};

/** Builds a script body that writes a marker file. */
export const markerScript = function markerScript(marker: string): string {
  return `require("node:fs").writeFileSync(${JSON.stringify(marker)}, "ran")`;
};

/** Waits for a delay without blocking the event loop. */
export const delay = async function delay(ms: number): Promise<void> {
  await new Promise<void>((resolve): void => {
    setTimeout((): void => {
      resolve();
    }, ms);
  });
};

/** Waits until a path exists. */
export const waitForFile = async function waitForFile(file: string): Promise<void> {
  if (await pathExists(file)) {
    return;
  }
  await delay(FIVE);
  await waitForFile(file);
};

/** Creates a stdin stream that aborts the controller before yielding. */
export const abortingStream = async function *abortingStream(
  controller: DeepReadonly<AbortController>,
): AsyncGenerator<Buffer> {
  await Promise.resolve();
  controller.abort();
  yield Buffer.from('x');
};

/** Parses the JSON stdout body of a command run. */
export const parsedJson = function parsedJson(result: RunView): unknown {
  return jsonOf(stringOf(parsed(result).stdout));
};

/** Asserts the raw stdout text of a command-run result. */
export const expectRawStdout = function expectRawStdout(
  result: RunView,
  expected: string,
): void {
  expect(result.result.stdout.toString()).toBe(expected);
};

/** Asserts the parsed stdout value of a command run. */
export const expectStdout = (
  result: RunView,
  expected: unknown,
): void => {
  expect(parsed(result).stdout).toBe(expected);
};

/** Runs the probe command and returns its parsed stdout. */
export const probeStdout = async (
  sb: DeepReadonly<Sandbox>,
  commandPaths: readonly string[],
): Promise<unknown> => parsed(await runProbe(sb, 'fs-command-probe', {
  allowCommands: ['fs-command-probe'],
  commandPaths,
})).stdout;

/** Captures the message and error thrown by a callback. */
export const failure = async function failure(run: () => unknown): Promise<Failure> {
  try {
    await run();
    return { error: NO_VALUE, message: '' };
  } catch (error: unknown) {
    return { error, message: errorOf(error).message };
  }
};
