import {
  type BeforeHook,
  type CheckHook,
  decodeJsonCases,
  defineCases,
} from '../json-cases.js';
import type { CaseContext, ToolCase } from '../cases.js';
import {
  type Fixture,
  seed,
  seeded,
  setup,
} from './edge-support.js';
import {
  namedKey121,
  namedKey122,
  namedKey144,
  namedKey145,
  namedKey71,
  namedKey75,
} from '../named-keys.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { diffCheck } from './edge-diff-actions.js';
import { mv } from '../magic-numbers.js';

type CaseTable = readonly ToolCase[];

const DIFF_FIXTURE: Readonly<Record<string, Fixture>> = {
  bin1: Buffer.from([mv('magic0'), mv('magic1')]),
  bin2: Buffer.from([mv('magic0'), mv('magic2')]),
  case1: 'ABC',
  case2: 'abc',
  [namedKey121]: 'one\n',
  [namedKey122]: null,
  [namedKey144]: 'two\n',
  [namedKey145]: 'not a dir',
  single: 'x',
};

/** Diff table. */
const Q1: string = `
  W3siaW5wdXQiOnsibGVmdCI6ImxlZnQiLCJyZWN1cnNpdmUiOnRydWUsInJpZ2h0IjoicmlnaHQifSwibmFtZSI6ImNvdmVycyBk
  aXJlY3RvcmllcywgaWdub3JlcywgYmluYXJ5IGFuZCBicmllZiBtb2RlcyIsInRvb2wiOiJkaWZmIiwiZXhwZWN0Ijp7ImJlZm9y
  ZSI6eyIkYmVmb3JlIjowfSwiY2hlY2siOnsiJGNoZWNrIjowfX19LHsiaW5wdXQiOnsiZXhjbHVkZSI6WyIqLmxvZyJdLCJsZWZ0
  IjoiYSIsInJlY3Vyc2l2ZSI6dHJ1ZSwicmlnaHQiOiJiIn0sIm5hbWUiOiJjb3ZlcnMgZXhjbHVkZWQgZGlyZWN0b3J5IG5hbWVz
  IiwidG9vbCI6ImRpZmYiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjF9LCJzdGRvdXRFcXVhbHMiOiIifX1d
`;
const Q1B: readonly BeforeHook[] = [
  async ({ root }: DeepReadonly<CaseContext>): Promise<void> => await seed(root, DIFF_FIXTURE),
  seeded({ [namedKey71]: 'a', [namedKey75]: 'b' }),
];
const Q1C: readonly CheckHook[] = [
  diffCheck,
];
const Q1H = { before: Q1B, check: Q1C };
const DIFF_CASES: CaseTable = decodeJsonCases(Q1, Q1H);

defineCases({ ...{ cases: DIFF_CASES, setup }, ...{ title: 'diff edge cases' } });
