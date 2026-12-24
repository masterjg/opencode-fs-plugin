import type {
  BeforeHook,
  CheckHook,
} from '../json-cases.js';
import { defineBatchSuite, repeatHooks } from './batch1-suite.js';
import { seed, setup } from './batch1-text-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import type { RunSpecResult } from '../helpers.js';

const Q1: string = `
  eyJ0aXRsZSI6InRhYywgcmV2IGFuZCBubCIsImNhc2VzIjpbeyJpbnB1dCI6e30sIm5hbWUiOiJyZXZlcnNlcyBsaW5lcyBhbmQg
  Y2hhcmFjdGVycyIsInRvb2wiOiJ0YWMiLCJleHBlY3QiOnsic3RkaW4iOiJhXG5iXG4iLCJzdGRvdXRFcXVhbHMiOiJiXG5hXG4i
  fX0seyJpbnB1dCI6e30sIm5hbWUiOiJyZXZlcnNlcyBsaW5lcyB3aXRob3V0IGEgdHJhaWxpbmcgbmV3bGluZSIsInRvb2wiOiJ0
  YWMiLCJleHBlY3QiOnsiY2hlY2siOnsiJGNoZWNrIjowfSwic3RkaW4iOiJhXG5iIn19LHsiaW5wdXQiOnsiYWxsIjp0cnVlLCJz
  ZXBhcmF0b3IiOiI6Iiwic3RhcnQiOnsiJHZhbHVlIjowfSwid2lkdGgiOnsiJHZhbHVlIjoxfX0sIm5hbWUiOiJudW1iZXJzIGV2
  ZXJ5IGxpbmUgZnJvbSBhIHN0YXJ0IHdpdGggd2lkdGggYW5kIHNlcGFyYXRvciIsInRvb2wiOiJubCIsImV4cGVjdCI6eyJjaGVj
  ayI6eyIkY2hlY2siOjJ9LCJzdGRpbiI6ImFcblxuYlxuIn19XX0=
`;
const expectStdout = function expectStdout(value: string): CheckHook {
  return (result): void => {
    expect(result.result.stdout.toString()).toBe(value);
  };
};
const Q1C = [
  expectStdout('b\na\n'),
  expectStdout('ba\ndc'),
  expectStdout('  5:a\n  6:\n  7:b\n'),
] satisfies readonly CheckHook[];
const Q1V: readonly unknown[] = [mv('magic5'), mv('magic3')];
defineBatchSuite(Q1, { ...{ check: Q1C, setup }, ...{ values: Q1V } });

const Q2: string = `
  eyJ0aXRsZSI6InBhc3RlIGFuZCBjb21tIiwiY2FzZXMiOlt7ImlucHV0Ijp7ImRlbGltaXRlcnMiOiI6IiwicGF0aHMiOlsiZmly
  c3QiLCJzZWNvbmQiXX0sIm5hbWUiOiJtZXJnZXMgZmlsZXMgaW4gcGFyYWxsZWwgYW5kIHNlcmlhbCBtb2RlIiwidG9vbCI6InBh
  c3RlIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjowfSwic3Rkb3V0RXF1YWxzIjoiYToxXG5iOjJcbjozXG4ifX0seyJp
  bnB1dCI6eyJkZWxpbWl0ZXJzIjoiOi0iLCJwYXRocyI6WyJmaXJzdCJdLCJzZXJpYWwiOnRydWV9LCJuYW1lIjoiY3ljbGVzIGRl
  bGltaXRlcnMgaW4gc2VyaWFsIG1vZGUiLCJ0b29sIjoicGFzdGUiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjF9LCJz
  dGRvdXRFcXVhbHMiOiJhOmJcbiJ9fSx7ImlucHV0Ijp7InNlcmlhbCI6dHJ1ZX0sIm5hbWUiOiJwYXN0ZXMgc3RkaW4gc2VyaWFs
  bHkiLCJ0b29sIjoicGFzdGUiLCJleHBlY3QiOnsic3RkaW4iOiJ4XG55XG4iLCJzdGRvdXRFcXVhbHMiOiJ4XHR5XG4ifX0seyJp
  bnB1dCI6eyJsZWZ0IjoibGVmdCIsInJpZ2h0IjoicmlnaHQifSwibmFtZSI6ImNvbXBhcmVzIHNvcnRlZCBmaWxlcyB3aXRoIGNv
  bHVtbiBzdXBwcmVzc2lvbiIsInRvb2wiOiJjb21tIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjoyfSwic3Rkb3V0RXF1
  YWxzIjoiYVxuXHRiXG5cdFx0Y1xuXHRkXG5lXG4ifX0seyJpbnB1dCI6eyJsZWZ0IjoibGVmdCIsInJpZ2h0IjoicmlnaHQiLCJz
  dXBwcmVzczEiOnRydWUsInN1cHByZXNzMyI6dHJ1ZX0sIm5hbWUiOiJzdXBwcmVzc2VzIHRoZSBsZWZ0IGFuZCBjb21tb24gY29s
  dW1ucyIsInRvb2wiOiJjb21tIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjozfSwic3Rkb3V0RXF1YWxzIjoiYlxuZFxu
  In19LHsiaW5wdXQiOnsibGVmdCI6ImxlZnQiLCJyaWdodCI6InJpZ2h0Iiwic3VwcHJlc3MyIjp0cnVlLCJzdXBwcmVzczMiOnRy
  dWV9LCJuYW1lIjoic3VwcHJlc3NlcyB0aGUgcmlnaHQgYW5kIGNvbW1vbiBjb2x1bW5zIiwidG9vbCI6ImNvbW0iLCJleHBlY3Qi
  OnsiYmVmb3JlIjp7IiRiZWZvcmUiOjR9LCJzdGRvdXRFcXVhbHMiOiJhXG5lXG4ifX0seyJpbnB1dCI6eyJsZWZ0IjoibGVmdCIs
  Im91dHB1dERlbGltaXRlciI6InwiLCJyaWdodCI6InJpZ2h0In0sIm5hbWUiOiJqb2lucyBjb21tb24gbGluZXMgd2l0aCBhIGN1
  c3RvbSBkZWxpbWl0ZXIiLCJ0b29sIjoiY29tbSIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6NX0sInN0ZG91dENvbnRh
  aW5zIjoifHxjIn19LHsiaW5wdXQiOnsibGVmdCI6ImxlZnQiLCJyaWdodCI6InJpZ2h0Iiwic3VwcHJlc3MxIjp0cnVlfSwibmFt
  ZSI6ImtlZXBzIHRoZSBjb21tb24gY29sdW1uIHdoZW4gb25seSB0aGUgbGVmdCBpcyBzdXBwcmVzc2VkIiwidG9vbCI6ImNvbW0i
  LCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjZ9LCJjaGVjayI6eyIkY2hlY2siOjB9fX0seyJpbnB1dCI6eyJsZWZ0Ijoi
  bGVmdCIsInJpZ2h0IjoicmlnaHQiLCJzdXBwcmVzczIiOnRydWV9LCJuYW1lIjoia2VlcHMgdGhlIGxlZnQgY29sdW1uIHdoZW4g
  b25seSB0aGUgcmlnaHQgaXMgc3VwcHJlc3NlZCIsInRvb2wiOiJjb21tIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjo3
  fSwic3Rkb3V0Q29udGFpbnMiOiJhIn19XX0=
`;
const seedCompare = seed({ left: 'a\nc\ne\n', right: 'b\nc\nd\n' });
const Q2B: readonly BeforeHook[] = [
  seed({ first: 'a\nb\n', second: '1\n2\n3\n' }),
  seed({ first: 'a\nb\n' }),
  ...repeatHooks(seedCompare, mv('magic6')),
];
const Q2C: readonly CheckHook[] = [
  (result: DeepReadonly<RunSpecResult<never>>): void => {
    expect(result.result.stdout.toString()).toContain('b');
    expect(result.result.stdout.toString()).toContain('c');
  },
];
defineBatchSuite(Q2, { ...{ before: Q2B, check: Q2C }, ...{ setup } });
