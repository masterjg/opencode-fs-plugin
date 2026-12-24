import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  atLeastOne,
  countIs,
  foundAtLeastZero,
  FS_TYPE,
  hasSuffix,
  lines,
  PRINTF_FORMAT,
  seedFile,
} from './find-parity-support.js';
import {
  type BeforeHook,
  buildToolCases,
  type CheckHook,
} from '../case-builder.js';
import type { CaseContext, ToolCase } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { NUMBER_416 } from '../numbers.js';
import { Q1 } from './find-parity-cases-b-data.js';
import type { RunSpecResult } from '../helpers.js';
import { seedReference } from './find-parity-support-inode.js';
import { ZERO } from '../../src/core/numbers.js';

const Q1B: readonly BeforeHook[] = [
  async (context: DeepReadonly<CaseContext>): Promise<void> => {
    await seedFile(context, ['empty', '']);
  },
  async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
    await fs.chmod(path.join(root, 'a.txt'), NUMBER_416);
  },
  seedReference,
  seedReference,
  seedReference,
];
const Q1C: readonly CheckHook[] = [
  (result: DeepReadonly<RunSpecResult<never>>): void => {
    expect(lines(result).some((line: string): boolean => line.includes('sub'))).toBe(true);
  },
  (result: DeepReadonly<RunSpecResult<never>>): void => {
    foundAtLeastZero(result);
  },
  atLeastOne(),
  countIs(ZERO),
  hasSuffix('empty'),
  atLeastOne(),
  atLeastOne(),
  atLeastOne(),
  foundAtLeastZero,
  countIs(ZERO),
  atLeastOne(),
  countIs(ZERO),
  foundAtLeastZero,
  foundAtLeastZero,
  foundAtLeastZero,
];
const Q1V: readonly unknown[] = [
  FS_TYPE,
  PRINTF_FORMAT,
];
const Q1H = { ...{ before: Q1B, check: Q1C }, ...{ values: Q1V } };
export const CASES_B: readonly ToolCase[] = buildToolCases(Q1, Q1H);
