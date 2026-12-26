import { describe, it } from 'vitest';
import { ONE, ZERO } from '../../src/core/numbers.js';

export type Row = readonly [string, () => void | Promise<void>];

/** Registers one suite of named rows. */
export const defineSuite = function defineSuite(title: string, rows: readonly Row[] = []): void {
  describe(title, (): void => {
    rows.forEach((entry: Row): void => {
      it(entry[ZERO], entry[ONE]);
    });
  });
};

/** Builds one named synchronous row. */
export const row = (
  name: string,
  body: () => void | Promise<void>,
): Row => Object.freeze<[string, () => void | Promise<void>]>([name, body]);
