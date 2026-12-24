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
  type CheckHook,
  decodeJsonCases,
} from '../json-cases.js';
import {
  inodeCountsTwo,
  seedReference,
  tmpfsOnly,
} from './find-parity-support-inode.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import type { RunSpecResult } from '../helpers.js';
import type { ToolCase } from '../cases.js';

const Q1: string = `
  W3siaW5wdXQiOnsibG5hbWUiOiIqLnR4dCIsInBhdGhzIjpbIi4iXX0sIm5hbWUiOiJtYXRjaGVzIHN5bWxpbmsgdGFyZ2V0cyBh
  bmQgZnVsbC1wYXRoIHJlZ2V4ZXMiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJjaGVjayI6eyIkY2hlY2siOjB9fX0seyJpbnB1
  dCI6eyJpbG5hbWUiOiJBLlRYVCIsInBhdGhzIjpbIi4iXX0sIm5hbWUiOiJtYXRjaGVzIHN5bWxpbmsgdGFyZ2V0cyBhbmQgZnVs
  bC1wYXRoIHJlZ2V4ZXM6IGlsbmFtZSIsInRvb2wiOiJmaW5kIiwiZXhwZWN0Ijp7ImNoZWNrIjp7IiRjaGVjayI6MX19fSx7Imlu
  cHV0Ijp7ImxuYW1lIjoiKi5ub25lIiwicGF0aHMiOlsiLiJdfSwibmFtZSI6Im1hdGNoZXMgc3ltbGluayB0YXJnZXRzIGFuZCBm
  dWxsLXBhdGggcmVnZXhlczogbG5hbWUgbWlzcyIsInRvb2wiOiJmaW5kIiwiZXhwZWN0Ijp7ImNoZWNrIjp7IiRjaGVjayI6Mn19
  fSx7ImlucHV0Ijp7ImlsbmFtZSI6Iioubm9uZSIsInBhdGhzIjpbIi4iXX0sIm5hbWUiOiJtYXRjaGVzIHN5bWxpbmsgdGFyZ2V0
  cyBhbmQgZnVsbC1wYXRoIHJlZ2V4ZXM6IGlsbmFtZSBtaXNzIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsiY2hlY2siOnsiJGNo
  ZWNrIjozfX19LHsiaW5wdXQiOnsicGF0aHMiOlsiLiJdLCJyZWdleCI6ImFcXC50eHQkIn0sIm5hbWUiOiJtYXRjaGVzIHN5bWxp
  bmsgdGFyZ2V0cyBhbmQgZnVsbC1wYXRoIHJlZ2V4ZXM6IHJlZ2V4IiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsiY2hlY2siOnsi
  JGNoZWNrIjo0fX19LHsiaW5wdXQiOnsiaXJlZ2V4IjoiQVxcLlRYVCQiLCJwYXRocyI6WyIuIl19LCJuYW1lIjoibWF0Y2hlcyBz
  eW1saW5rIHRhcmdldHMgYW5kIGZ1bGwtcGF0aCByZWdleGVzOiBpcmVnZXgiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJjaGVj
  ayI6eyIkY2hlY2siOjV9fX0seyJpbnB1dCI6eyJwYXRocyI6WyIuIl0sInVpZCI6eyIkdmFsdWUiOjB9fSwibmFtZSI6Im1hdGNo
  ZXMgb3duZXJzLCBncm91cHMsIGxpbmtzLCBpbm9kZXMgYW5kIHNhbWUtZmlsZSIsInRvb2wiOiJmaW5kIiwiZXhwZWN0Ijp7ImNo
  ZWNrIjp7IiRjaGVjayI6Nn19fSx7ImlucHV0Ijp7ImdpZCI6eyIkdmFsdWUiOjF9LCJwYXRocyI6WyIuIl19LCJuYW1lIjoibWF0
  Y2hlcyBvd25lcnMsIGdyb3VwcywgbGlua3MsIGlub2RlcyBhbmQgc2FtZS1maWxlOiBnaWQiLCJ0b29sIjoiZmluZCIsImV4cGVj
  dCI6eyJjaGVjayI6eyIkY2hlY2siOjd9fX0seyJpbnB1dCI6eyJwYXRocyI6WyIuIl0sInVzZXIiOnsiJHZhbHVlIjoyfX0sIm5h
  bWUiOiJtYXRjaGVzIG93bmVycywgZ3JvdXBzLCBsaW5rcywgaW5vZGVzIGFuZCBzYW1lLWZpbGU6IHVzZXIgbmFtZSIsInRvb2wi
  OiJmaW5kIiwiZXhwZWN0Ijp7ImNoZWNrIjp7IiRjaGVjayI6OH19fSx7ImlucHV0Ijp7Imdyb3VwIjp7IiR2YWx1ZSI6M30sInBh
  dGhzIjpbIi4iXX0sIm5hbWUiOiJtYXRjaGVzIG93bmVycywgZ3JvdXBzLCBsaW5rcywgaW5vZGVzIGFuZCBzYW1lLWZpbGU6IG51
  bWVyaWMgZ3JvdXAiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJjaGVjayI6eyIkY2hlY2siOjl9fX0seyJpbnB1dCI6eyJwYXRo
  cyI6WyIuIl0sInVzZXIiOiJkZWZpbml0ZWx5LW5vdC1hLXVzZXIifSwibmFtZSI6Im1hdGNoZXMgb3duZXJzLCBncm91cHMsIGxp
  bmtzLCBpbm9kZXMgYW5kIHNhbWUtZmlsZTogdW5rbm93biB1c2VyIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsiY2hlY2siOnsi
  JGNoZWNrIjoxMH19fSx7ImlucHV0Ijp7ImxpbmtzIjoiKzEiLCJwYXRocyI6WyIuIl19LCJuYW1lIjoibWF0Y2hlcyBvd25lcnMs
  IGdyb3VwcywgbGlua3MsIGlub2RlcyBhbmQgc2FtZS1maWxlOiBsaW5rcyIsInRvb2wiOiJmaW5kIiwiZXhwZWN0Ijp7ImNoZWNr
  Ijp7IiRjaGVjayI6MTF9fX0seyJpbnB1dCI6eyJwYXRocyI6WyIuIl19LCJuYW1lIjoibWF0Y2hlcyBvd25lcnMsIGdyb3Vwcywg
  bGlua3MsIGlub2RlcyBhbmQgc2FtZS1maWxlOiBpbm9kZSIsInRvb2wiOiJmaW5kIiwiZXhwZWN0Ijp7ImNoZWNrIjp7IiRjaGVj
  ayI6MTJ9fX0seyJpbnB1dCI6eyJwYXRocyI6WyIuIl0sInNhbWVmaWxlIjoiYS50eHQifSwibmFtZSI6Im1hdGNoZXMgb3duZXJz
  LCBncm91cHMsIGxpbmtzLCBpbm9kZXMgYW5kIHNhbWUtZmlsZTogc2FtZWZpbGUiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJj
  aGVjayI6eyIkY2hlY2siOjEzfX19LHsiaW5wdXQiOnsiZnN0eXBlIjoidG1wZnMiLCJwYXRocyI6WyIuIl19LCJuYW1lIjoibWF0
  Y2hlcyBmaWxlc3lzdGVtIHR5cGUgYW5kIG5ld2VyWFkiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJjaGVjayI6eyIkY2hlY2si
  OjE0fX19LHsiaW5wdXQiOnsibmV3ZXJYWSI6Im1tOnJlZmVyZW5jZSIsInBhdGhzIjpbIi4iXX0sIm5hbWUiOiJtYXRjaGVzIGZp
  bGVzeXN0ZW0gdHlwZSBhbmQgbmV3ZXJYWTogcmVmZXJlbmNlIG10aW1lIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsiYmVmb3Jl
  Ijp7IiRiZWZvcmUiOjB9LCJjaGVjayI6eyIkY2hlY2siOjE1fX19LHsiaW5wdXQiOnsicGF0aHMiOlsiLiJdLCJzaXplIjoiKzFj
  IiwidHlwZSI6ImYifSwibmFtZSI6Im1hdGNoZXMgZmlsZXN5c3RlbSB0eXBlIGFuZCBuZXdlclhZOiBzaXplIGJ5dGVzIiwidG9v
  bCI6ImZpbmQiLCJleHBlY3QiOnsiY2hlY2siOnsiJGNoZWNrIjoxNn19fSx7ImlucHV0Ijp7InBhdGhzIjpbIi4iXSwic2l6ZSI6
  Ii0xMHciLCJ0eXBlIjoiZiJ9LCJuYW1lIjoibWF0Y2hlcyBmaWxlc3lzdGVtIHR5cGUgYW5kIG5ld2VyWFk6IHNpemUgd29yZHMi
  LCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJjaGVjayI6eyIkY2hlY2siOjE3fX19LHsiaW5wdXQiOnsicGF0aHMiOlsiLiJdLCJz
  aXplIjoiMWIiLCJ0eXBlIjoiZiJ9LCJuYW1lIjoibWF0Y2hlcyBmaWxlc3lzdGVtIHR5cGUgYW5kIG5ld2VyWFk6IHNpemUgYmxv
  Y2tzIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsiY2hlY2siOnsiJGNoZWNrIjoxOH19fV0=
`;
const Q1B: readonly BeforeHook[] = [
  seedReference,
];
const Q1C: readonly CheckHook[] = [
  hasSuffix('link'),
  ...countChecks(
    mv('magic1'),
    mv('magic0'),
    mv('magic0'),
    mv('magic1'),
  ),
  (result: DeepReadonly<RunSpecResult<never>>): void => {
    expectCount(result, mv('magic1'));
  },
  ...repeatedChecks(mv('magic2'), atLeastOne),
  (result: DeepReadonly<RunSpecResult<never>>): void => {
    expect(lines(result).length).toBeGreaterThan(mv('magic0'));
  },
  ...repeatedChecks(mv('magic1'), atLeastOne),
  countIs(mv('magic0')),
  hasSuffix('a.txt'),
  inodeCountsTwo,
  countIs(mv('magic2')),
  tmpfsOnly,
  hasSuffix('a.txt'),
  ...repeatedChecks(mv('magic2'), atLeastOne),
  countIs(mv('magic0')),
];
const Q1V: readonly unknown[] = [
  OWNER_INFO.uid,
  OWNER_INFO.gid,
  OWNER_INFO.name,
  String(OWNER_INFO.gid),
];
const Q1H = { ...{ before: Q1B, check: Q1C }, ...{ values: Q1V } };
export const CASES_A: readonly ToolCase[] = decodeJsonCases(Q1, Q1H);
