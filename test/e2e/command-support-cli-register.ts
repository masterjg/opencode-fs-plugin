import {
  describe,
  it,
} from 'vitest';
import {
  magic0,
  magic1,
  magic2,
} from '../magic-numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { makeSandbox } from '../helpers.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/** One asynchronous command test body. */
export type CaseRun = (context: DeepReadonly<{ root: string; sb: Sandbox }>) => Promise<void>;

/** One describe title, test name, and body run against a fresh sandbox. */
export type CaseRow = Readonly<readonly [
title: string,
name: string,
run: CaseRun,
]>;

/**
 * Builds one command test row.
 *
 * @param title - Describe title.
 * @param name - Test name.
 * @param run - Test body.
 * @returns The row.
 */
export const commandCase = (
  title: string,
  name: string,
  run: CaseRun,
): CaseRow => [
  title,
  name,
  run,
];

/** Creates an isolated sandbox for one command test. */
export const commandSandbox = async (): Promise<Sandbox> => {
  const { sb }: { sb: Sandbox } = await makeSandbox('fs-command-');
  return sb;
};

/**
 * Registers every row under its describe title.
 *
 * @param rows - Titles, test names, and bodies.
 */
export const register = (rows: readonly CaseRow[]): void => {
  const titles: string[] = [...new Set<string>(rows.map((row: CaseRow): string => row[magic0]))];
  for (const title of titles) {
    describe(title, (): void => {
      for (const row of rows) {
        if (row[magic0] === title) {
          it(row[magic1], async (): Promise<void> => {
            await row[magic2](await makeSandbox('fs-command-'));
          });
        }
      }
    });
  }
};
