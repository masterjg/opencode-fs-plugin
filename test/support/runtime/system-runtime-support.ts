import * as fs from 'node:fs/promises';
import * as os from 'node:os';
import * as path from 'node:path';
import type { Ro } from '@/core/readonly/ro.js';
import { SystemRuntime } from '@/core/runtime/system-runtime.js';

const TIMEOUT_DELAY_MS = 10;

const CALLBACK_FIRED = 1;

/**
 * Handles the measure timeout operation.
 *
 * @param runtime The runtime input.
 * @returns The resulting value.
 */
const measureTimeout = async function measureTimeout(runtime: Ro<SystemRuntime>): Promise<number> {
  return await new Promise<number>((resolve: (value: number) => void): void => {
    runtime.setTimeout((): void => resolve(CALLBACK_FIRED), TIMEOUT_DELAY_MS);
  });
};

/**
 * Handles the with system runtime file operation.
 *
 * @param run The run input.
 */
const withSystemRuntimeFile = async function withSystemRuntimeFile(
  run: (systemRuntime: Ro<SystemRuntime>, file: string) => Promise<void>,
): Promise<void> {
  const runtime = new SystemRuntime();
  const root: string = await fs.mkdtemp(path.join(os.tmpdir(), 'fs-system-runtime-'));
  try {
    const file: string = path.join(root, 'sample.txt');
    await runtime.fs.writeFile(file, 'hello');
    await run(runtime, file);
  } finally {
    await fs.rm(root, { force: true, recursive: true });
  }
};

/**
 * Shared SystemRuntime test fixtures.
 */
export const systemRuntimeSupport = {
  measureTimeout,
  withSystemRuntimeFile,
};
