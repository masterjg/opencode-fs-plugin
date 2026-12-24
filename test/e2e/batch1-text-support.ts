import { sandboxSetup, writeHook } from './batch1-suite.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { RunSpecResult } from '../helpers.js';

/** Creates the sandbox context for one case. */
export const setup = sandboxSetup('fs-batch1-text-');

/** Builds a `before` hook that writes fixture files. */
export const seed = writeHook;

/** Splits stdout into trimmed lines. */
export const outputLines = (result: DeepReadonly<RunSpecResult<never>>): string[] => {
  const text: string = result.result.stdout.toString().trim();
  return text.split('\n');
};
