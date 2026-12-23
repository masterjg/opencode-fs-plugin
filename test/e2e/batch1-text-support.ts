import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import { makeSandbox, type RunSpecResult } from '../helpers.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { eachSequential } from '../../src/core/sequential.js';

type SeedHook = (context: DeepReadonly<CaseContext>) => Promise<void>;

/** Creates the sandbox context for one case. */
export const setup: () => Promise<CaseContext> = async (): Promise<CaseContext> => await makeSandbox('fs-batch1-text-');

/**
 * Builds a `before` hook that writes fixture files.
 *
 * @param files - Fixture file names and their contents.
 * @returns The hook that writes every file.
 */
export const seed = (files: Readonly<Record<string, string>>): SeedHook => async (
  { root }: DeepReadonly<CaseContext>,
): Promise<void> => {
  await eachSequential(Object.entries(files), async ([name, content]): Promise<void> => {
    await fs.writeFile(path.join(root, name), content);
  });
};

/**
 * Splits stdout into trimmed lines.
 *
 * @param result - Tool result.
 * @returns The output lines.
 */
export const outputLines = (result: DeepReadonly<RunSpecResult<never>>): string[] => {
  const text: string = result.result.stdout.toString().trim();
  return text.split('\n');
};
