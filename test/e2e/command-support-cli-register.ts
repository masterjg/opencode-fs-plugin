import { describe, it } from 'vitest';
import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import { buildHookTriples } from './command-data-tables.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { makeSandbox } from '../helpers.js';
import type { Sandbox } from '../../src/core/sandbox.js';

/** One asynchronous command test body. */
export type CaseRun = (context: DeepReadonly<{ root: string; sb: Sandbox }>) => Promise<void>;

/** Context passed to one command case hook. */
export type RunContext = CaseRun extends (context: infer Context) => Promise<void> ? Context : never;

/** One describe title, test name, and body run against a fresh sandbox. */
export type CaseRow = Readonly<readonly [
title: string,
name: string,
run: CaseRun,
]>;

type HookList = readonly CaseRun[];

/** Decodes compact JSON command rows with their run callbacks. */
const decodeCommandRows = (data: unknown, hooks: HookList): readonly CaseRow[] => {
  const rows = buildHookTriples(data, hooks);
  return rows;
};

/** Creates an isolated sandbox for one command test. */
export const commandSandbox = async (): Promise<Sandbox> => {
  const { sb }: { sb: Sandbox } = await makeSandbox('fs-command-');
  return sb;
};

/** Registers every row under its describe title. */
const register = (rows: readonly CaseRow[]): void => {
  const titles: readonly string[] = Array.from(new Set<string>(rows.map((row: CaseRow): string => row[ZERO])));
  for (const title of titles) {
    describe(title, (): void => {
      for (const row of rows) {
        if (row[ZERO] === title) {
          it(row[ONE], async (): Promise<void> => {
            await row[TWO](await makeSandbox('fs-command-'));
          });
        }
      }
    });
  }
};

/** Decodes and registers one compact command row table. */
export const runCommandRows = (data: unknown, hooks: HookList): void => register(decodeCommandRows(data, hooks));
