import {
  type BeforeHook,
  buildToolCases,
  type CheckHook,
  defineCases,
} from '../case-builder.js';
import type { CaseContext, ToolCase } from '../cases.js';
import {
  type Fixture,
  seed,
  seeded,
  setup,
} from './edge-support.js';
import {
  ONE,
  TWO,
  ZERO,
} from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { diffCheck } from './edge-diff-actions.js';
import { stateExpect } from '../fixture-values.js';
import { withProperty } from '../values.js';

type CaseTable = readonly ToolCase[];

const DIFF_FIXTURE: Readonly<Record<string, Fixture>> = {
  bin1: Buffer.from([ZERO, ONE]),
  bin2: Buffer.from([ZERO, TWO]),
  case1: 'ABC',
  case2: 'abc',
  ...withProperty('left/sub/a', 'one\n'),
  ...withProperty('left/sub/mixed', null),
  ...withProperty('right/sub/a', 'two\n'),
  ...withProperty('right/sub/mixed', 'not a dir'),
  single: 'x',
};

/** Diff table. */
const Q1: unknown = [
  {
    expect: stateExpect({ before: ZERO, check: ZERO }),
    input: {
      left: 'left',
      recursive: true,
      right: 'right',
    },
    name: 'covers directories, ignores, binary and brief modes',
    tool: 'diff',
  },
  {
    expect: stateExpect({ before: ONE, stdoutEquals: '' }),
    input: {
      exclude: ['*.log'],
      left: 'a',
      recursive: true,
      right: 'b',
    },
    name: 'covers excluded directory names',
    tool: 'diff',
  },
];
const Q1B: readonly BeforeHook[] = [
  async ({ root }: DeepReadonly<CaseContext>): Promise<void> => await seed(root, DIFF_FIXTURE),
  seeded({ ...withProperty('a/skip.log', 'a'), ...withProperty('b/skip.log', 'b') }),
];
const Q1C: readonly CheckHook[] = [
  diffCheck,
];
const Q1H = { before: Q1B, check: Q1C };
const DIFF_CASES: CaseTable = buildToolCases(Q1, Q1H);

defineCases({ ...{ cases: DIFF_CASES, setup }, ...{ title: 'diff edge cases' } });
