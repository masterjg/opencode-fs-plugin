import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  makeSandbox,
  type RunSpecResult,
} from '../helpers.js';
import type { CaseContext } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';

/**
 * Builds a `before` hook that writes one fixture file.
 *
 * @param name - File name relative to the sandbox root.
 * @param content - File content.
 * @returns The hook that writes the file.
 */
export const seedFile = function seedFile(
  name: string,
  content: string,
): (context: DeepReadonly<CaseContext>) => Promise<void> {
  return async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
    await fs.writeFile(path.join(root, name), content);
  };
};

/**
 * Creates a sandbox preloaded with fixture files.
 *
 * @param contents - Fixture file names and their contents.
 * @returns The sandbox context.
 */
export const sandboxWith = async function sandboxWith(
  contents: DeepReadonly<Record<string, string>>,
): Promise<CaseContext> {
  const context: CaseContext = await makeSandbox();
  await Promise.all(
    Object.entries(contents).map(
      async ([name, content]: DeepReadonly<[string, string]>): Promise<void> => await seedFile(name, content)(context),
    ),
  );
  return context;
};

/**
 * Splits wc output into its numeric columns.
 *
 * @param result - Tool result.
 * @returns The whitespace-separated columns.
 */
export const wcColumns = function wcColumns(result: DeepReadonly<RunSpecResult<never>>): string[] {
  return result.result.stdout.toString().trim()
    .split(/\s+/u);
};

/**
 * Asserts that stdout contains no blank line.
 *
 * @param result - Tool result.
 */
export const noBlankLine = function noBlankLine(result: DeepReadonly<RunSpecResult<never>>): void {
  expect(result.result.stdout.toString()).not.toContain('\n\n');
};
