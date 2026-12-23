import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type CaseContext,
  defineToolCases,
  type ToolCase,
} from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { makeSandbox } from '../helpers.js';

/** @returns An empty sandbox context. */
export const setup: () => Promise<CaseContext> = async (): Promise<CaseContext> => await makeSandbox();

/**
 * Writes fixture files, creating parent directories.
 *
 * @param root - Sandbox root.
 * @param files - Relative path to file content.
 * @returns Resolves once every file exists.
 */
export const seed = async function seed(root: string, files: DeepReadonly<Record<string, string>>): Promise<void> {
  await Promise.all(
    Object.entries(files).map(async ([name, content]: DeepReadonly<[string, string]>): Promise<void> => {
      const target: string = path.join(root, name);
      await fs.mkdir(path.dirname(target), { recursive: true });
      await fs.writeFile(target, content);
    }),
  );
};

/**
 * Builds a sandbox with fixture files and optional extra setup.
 *
 * @param files - Relative path to file content.
 * @param step - Extra fixture work.
 * @returns The fixture context.
 */
export const fixture = async function fixture(
  files: DeepReadonly<Record<string, string>>,
  step?: (caseContext: DeepReadonly<CaseContext>) => Promise<void>,
): Promise<CaseContext> {
  const context: CaseContext = await makeSandbox();
  await seed(context.root, files);
  await step?.(context);
  return context;
};

/** One titled case table with its fixture factory. */
export type Table = readonly [
  string,
  () => Promise<CaseContext>,
  readonly ToolCase[],
];

/**
 * Registers every table of one top-level suite.
 *
 * @param tables - Tables belonging to the suite.
 */
export const register = function register(tables: DeepReadonly<readonly Table[]>): void {
  for (const [
    title,
    make,
    cases,
  ] of tables) {
    defineToolCases(
      title,
      make,
      cases,
    );
  }
};
