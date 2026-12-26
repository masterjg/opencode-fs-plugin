import { defineToolCases, type ToolCase } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import type { SetupHook } from '../case-builder.js';

export type Table = readonly [
  string,
  SetupHook,
  readonly ToolCase[],
];

export const register = (tables: DeepReadonly<readonly Table[]>): void => {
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
