import { describe, it } from 'vitest';
import {
  type MutationCase,
  type MutationRun,
  withFixture,
} from './security-path-support-fixtures.js';
import { MUTATION_CASES_A } from './security-path-support-cases-a.js';
import { MUTATION_CASES_B } from './security-path-support-cases-b.js';
import { MUTATION_CASES_C } from './security-path-support-cases-c.js';
import { MUTATION_CASES_D } from './security-path-support-cases-d.js';
import { MUTATION_CASES_E } from './security-path-support-cases-e.js';
import { MUTATION_CASES_F } from './security-path-support-cases-f.js';
import { resolvesSandboxRoot } from './security-path-support-cases-root.js';

const MUTATION_GROUPS: readonly (readonly MutationCase[])[] = [
  MUTATION_CASES_A,
  MUTATION_CASES_B,
  MUTATION_CASES_C,
  MUTATION_CASES_D,
  MUTATION_CASES_E,
  MUTATION_CASES_F,
];
const MUTATION_CASES: readonly MutationCase[] = MUTATION_GROUPS.flat();

describe('sandbox root resolution', (): void => {
  it('returns the sandbox root for resolveForCreate(".")', resolvesSandboxRoot);
});

describe('final symlink mutation gating', (): void => {
  MUTATION_CASES.forEach(([name, run]: readonly [string, MutationRun]): void => {
    it(name, async (): Promise<void> => await withFixture(run));
  });
});
