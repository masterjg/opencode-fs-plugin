import {
  atLeastOne,
  countChecks,
  countIs,
  expectCount,
  hasSuffix,
  lines,
  OWNER_INFO,
  repeatedChecks,
} from './find-parity-support.js';
import {
  type BeforeHook,
  buildToolCases,
  type CheckHook,
} from '../case-builder.js';
import {
  inodeCountsTwo,
  seedReference,
  tmpfsOnly,
} from './find-parity-support-inode.js';
import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { Q1 } from './find-parity-cases-a-data.js';
import type { RunSpecResult } from '../helpers.js';
import type { ToolCase } from '../cases.js';

const Q1B: readonly BeforeHook[] = [
  seedReference,
];
const Q1C: readonly CheckHook[] = [
  hasSuffix('link'),
  ...countChecks(
    ONE,
    ZERO,
    ZERO,
    ONE,
  ),
  (result: DeepReadonly<RunSpecResult<never>>): void => {
    expectCount(result, ONE);
  },
  ...repeatedChecks(TWO, atLeastOne),
  (result: DeepReadonly<RunSpecResult<never>>): void => {
    expect(lines(result).length).toBeGreaterThan(ZERO);
  },
  ...repeatedChecks(ONE, atLeastOne),
  countIs(ZERO),
  hasSuffix('a.txt'),
  inodeCountsTwo,
  countIs(TWO),
  tmpfsOnly,
  hasSuffix('a.txt'),
  ...repeatedChecks(TWO, atLeastOne),
  countIs(ZERO),
];
const Q1V: readonly unknown[] = [
  OWNER_INFO.uid,
  OWNER_INFO.gid,
  OWNER_INFO.name,
  String(OWNER_INFO.gid),
];
const Q1H = { ...{ before: Q1B, check: Q1C }, ...{ values: Q1V } };
export const CASES_A: readonly ToolCase[] = buildToolCases(Q1, Q1H);
