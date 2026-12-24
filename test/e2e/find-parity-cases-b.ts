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
  type CheckHook,
  decodeJsonCases,
} from '../json-cases.js';
import type { CaseContext, ToolCase } from '../cases.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import type { RunSpecResult } from '../helpers.js';
import { seedReference } from './find-parity-support-inode.js';

const Q1: string = `
  W3siaW5wdXQiOnsicGF0aFBhdHRlcm4iOiIqc3ViKiIsInBhdGhzIjpbIi4iXX0sIm5hbWUiOiJtYXRjaGVzIGZpbGVzeXN0ZW0g
  dHlwZSBhbmQgbmV3ZXJYWTogcGF0aCBwYXR0ZXJuIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsiY2hlY2siOnsiJGNoZWNrIjow
  fX19LHsiaW5wdXQiOnsicGF0aHMiOlsiLiJdLCJzaXplIjoiMSIsInR5cGUiOiJmIn0sIm5hbWUiOiJtYXRjaGVzIGZpbGVzeXN0
  ZW0gdHlwZSBhbmQgbmV3ZXJYWTogc2l6ZSB3aXRob3V0IHN1ZmZpeCIsInRvb2wiOiJmaW5kIiwiZXhwZWN0Ijp7ImNoZWNrIjp7
  IiRjaGVjayI6MX19fSx7ImlucHV0Ijp7InBhdGhzIjpbIi4iXSwic2l6ZSI6ImJvZ3VzIn0sIm5hbWUiOiJtYXRjaGVzIGZpbGVz
  eXN0ZW0gdHlwZSBhbmQgbmV3ZXJYWTogaW52YWxpZCBzaXplIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsiZXJyb3IiOiJpbnZh
  bGlkIn19LHsiaW5wdXQiOnsibmV3ZXJYWSI6ImJhZCIsInBhdGhzIjpbIi4iXX0sIm5hbWUiOiJtYXRjaGVzIGZpbGVzeXN0ZW0g
  dHlwZSBhbmQgbmV3ZXJYWTogaW52YWxpZCBuZXdlclhZIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsiZXJyb3IiOiJpbnZhbGlk
  In19LHsiaW5wdXQiOnsibW1pbiI6Ii0xIiwicGF0aHMiOlsiLiJdfSwibmFtZSI6InN1cHBvcnRzIGFnZSwgZW1wdHksIHBlcm1p
  c3Npb24sIGxpbmsgY291bnQgYW5kIGdyb3VwIHByZWRpY2F0ZXMiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJjaGVjayI6eyIk
  Y2hlY2siOjJ9fX0seyJpbnB1dCI6eyJtbWluIjoiKzEiLCJwYXRocyI6WyIuIl19LCJuYW1lIjoic3VwcG9ydHMgYWdlLCBlbXB0
  eSwgcGVybWlzc2lvbiwgbGluayBjb3VudCBhbmQgZ3JvdXAgcHJlZGljYXRlczogb2xkIG1pbnV0ZXMiLCJ0b29sIjoiZmluZCIs
  ImV4cGVjdCI6eyJjaGVjayI6eyIkY2hlY2siOjN9fX0seyJpbnB1dCI6eyJlbXB0eSI6dHJ1ZSwicGF0aHMiOlsiLiJdfSwibmFt
  ZSI6InN1cHBvcnRzIGFnZSwgZW1wdHksIHBlcm1pc3Npb24sIGxpbmsgY291bnQgYW5kIGdyb3VwIHByZWRpY2F0ZXM6IGVtcHR5
  IiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjB9LCJjaGVjayI6eyIkY2hlY2siOjR9fX0seyJp
  bnB1dCI6eyJwYXRocyI6WyIuIl0sInBlcm0iOiI2NDAifSwibmFtZSI6InN1cHBvcnRzIGFnZSwgZW1wdHksIHBlcm1pc3Npb24s
  IGxpbmsgY291bnQgYW5kIGdyb3VwIHByZWRpY2F0ZXM6IHBlcm1pc3Npb24iLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJiZWZv
  cmUiOnsiJGJlZm9yZSI6MX0sImNoZWNrIjp7IiRjaGVjayI6NX19fSx7ImlucHV0Ijp7ImxpbmtzIjoiLTMiLCJwYXRocyI6WyIu
  Il19LCJuYW1lIjoic3VwcG9ydHMgYWdlLCBlbXB0eSwgcGVybWlzc2lvbiwgbGluayBjb3VudCBhbmQgZ3JvdXAgcHJlZGljYXRl
  czogbGlua3MgYmVsb3ciLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJjaGVjayI6eyIkY2hlY2siOjZ9fX0seyJpbnB1dCI6eyJs
  aW5rcyI6IjIiLCJwYXRocyI6WyIuIl19LCJuYW1lIjoic3VwcG9ydHMgYWdlLCBlbXB0eSwgcGVybWlzc2lvbiwgbGluayBjb3Vu
  dCBhbmQgZ3JvdXAgcHJlZGljYXRlczogbGlua3MgZXhhY3QiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJjaGVjayI6eyIkY2hl
  Y2siOjd9fX0seyJpbnB1dCI6eyJncm91cCI6InJvb3QiLCJwYXRocyI6WyIuIl19LCJuYW1lIjoic3VwcG9ydHMgYWdlLCBlbXB0
  eSwgcGVybWlzc2lvbiwgbGluayBjb3VudCBhbmQgZ3JvdXAgcHJlZGljYXRlczogcm9vdCBncm91cCIsInRvb2wiOiJmaW5kIiwi
  ZXhwZWN0Ijp7ImNoZWNrIjp7IiRjaGVjayI6OH19fSx7ImlucHV0Ijp7Imdyb3VwIjoiZGVmaW5pdGVseS1ub3QtYS1ncm91cCIs
  InBhdGhzIjpbIi4iXX0sIm5hbWUiOiJzdXBwb3J0cyBhZ2UsIGVtcHR5LCBwZXJtaXNzaW9uLCBsaW5rIGNvdW50IGFuZCBncm91
  cCBwcmVkaWNhdGVzOiB1bmtub3duIGdyb3VwIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsiY2hlY2siOnsiJGNoZWNrIjo5fX19
  LHsiaW5wdXQiOnsiZnN0eXBlIjp7IiR2YWx1ZSI6MH0sInBhdGhzIjpbIi4iXX0sIm5hbWUiOiJzdXBwb3J0cyBhZ2UsIGVtcHR5
  LCBwZXJtaXNzaW9uLCBsaW5rIGNvdW50IGFuZCBncm91cCBwcmVkaWNhdGVzOiBmaWxlc3lzdGVtIiwidG9vbCI6ImZpbmQiLCJl
  eHBlY3QiOnsiY2hlY2siOnsiJGNoZWNrIjoxMH19fSx7ImlucHV0Ijp7ImZzdHlwZSI6ImRlZmluaXRlbHktbm90LWEtZnMiLCJw
  YXRocyI6WyIuIl19LCJuYW1lIjoic3VwcG9ydHMgYWdlLCBlbXB0eSwgcGVybWlzc2lvbiwgbGluayBjb3VudCBhbmQgZ3JvdXAg
  cHJlZGljYXRlczogdW5rbm93biBmaWxlc3lzdGVtIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsiY2hlY2siOnsiJGNoZWNrIjox
  MX19fSx7ImlucHV0Ijp7Im5ld2VyWFkiOiJhYTpyZWZlcmVuY2UiLCJwYXRocyI6WyIuIl19LCJuYW1lIjoic3VwcG9ydHMgbmV3
  ZXJYWSB0aW1lIGZpZWxkcyIsInRvb2wiOiJmaW5kIiwiZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjoyfSwiY2hlY2siOnsi
  JGNoZWNrIjoxMn19fSx7ImlucHV0Ijp7Im5ld2VyWFkiOiJjYzpyZWZlcmVuY2UiLCJwYXRocyI6WyIuIl19LCJuYW1lIjoic3Vw
  cG9ydHMgbmV3ZXJYWSB0aW1lIGZpZWxkczogY3RpbWUiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9y
  ZSI6M30sImNoZWNrIjp7IiRjaGVjayI6MTN9fX0seyJpbnB1dCI6eyJuZXdlclhZIjoiQkI6cmVmZXJlbmNlIiwicGF0aHMiOlsi
  LiJdfSwibmFtZSI6InN1cHBvcnRzIG5ld2VyWFkgdGltZSBmaWVsZHM6IGJpcnRoIiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsi
  YmVmb3JlIjp7IiRiZWZvcmUiOjR9LCJjaGVjayI6eyIkY2hlY2siOjE0fX19LHsiaW5wdXQiOnsibmFtZSI6ImEudHh0IiwicGF0
  aHMiOlsiLiJdLCJwcmludGYiOnsiJHZhbHVlIjoxfX0sIm5hbWUiOiJmb3JtYXRzIHByaW50ZiBvdXRwdXQgaW5jbHVkaW5nIHRp
  bWVzdGFtcHMgYW5kIGVzY2FwZXMiLCJ0b29sIjoiZmluZCIsImV4cGVjdCI6eyJzdGRvdXRDb250YWlucyI6ImEudHh0In19LHsi
  aW5wdXQiOnsibmFtZSI6ImEudHh0IiwicGF0aHMiOlsiLiJdLCJwcmludGYiOiJcXCJ9LCJuYW1lIjoiZm9ybWF0cyBwcmludGYg
  b3V0cHV0IGluY2x1ZGluZyB0aW1lc3RhbXBzIGFuZCBlc2NhcGVzOiB0cmFpbGluZyBlc2NhcGUiLCJ0b29sIjoiZmluZCIsImV4
  cGVjdCI6eyJzdGRvdXRDb250YWlucyI6IlxcIn19LHsiaW5wdXQiOnsibmFtZSI6ImxpbmsiLCJwYXRocyI6WyIuIl0sInByaW50
  ZiI6IiVsXFxuIn0sIm5hbWUiOiJmb3JtYXRzIHByaW50ZiBvdXRwdXQgaW5jbHVkaW5nIHRpbWVzdGFtcHMgYW5kIGVzY2FwZXM6
  IGxpbmsgdGFyZ2V0IiwidG9vbCI6ImZpbmQiLCJleHBlY3QiOnsic3Rkb3V0Q29udGFpbnMiOiJhLnR4dCJ9fV0=
`;
const Q1B: readonly BeforeHook[] = [
  async (context: DeepReadonly<CaseContext>): Promise<void> => {
    await seedFile(context, ['empty', '']);
  },
  async ({ root }: DeepReadonly<CaseContext>): Promise<void> => {
    await fs.chmod(path.join(root, 'a.txt'), mv('magic0o640'));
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
  countIs(mv('magic0')),
  hasSuffix('empty'),
  atLeastOne(),
  atLeastOne(),
  atLeastOne(),
  foundAtLeastZero,
  countIs(mv('magic0')),
  atLeastOne(),
  countIs(mv('magic0')),
  foundAtLeastZero,
  foundAtLeastZero,
  foundAtLeastZero,
];
const Q1V: readonly unknown[] = [
  FS_TYPE,
  PRINTF_FORMAT,
];
const Q1H = { ...{ before: Q1B, check: Q1C }, ...{ values: Q1V } };
export const CASES_B: readonly ToolCase[] = decodeJsonCases(Q1, Q1H);
