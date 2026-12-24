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
[{"input":{"pathPattern":"*sub*","paths":["."]},"name":"matches filesystem type and newerXY: path \
pattern","tool":"find","expect":{"check":{"$check":0}}},{"input":{"paths":["."],"size":"1","type":"f"},\
"name":"matches filesystem type and newerXY: size without suffix","tool":"find",\
"expect":{"check":{"$check":1}}},{"input":{"paths":["."],"size":"bogus"},"name":"matches filesystem type \
and newerXY: invalid size","tool":"find","expect":{"error":"invalid"}},{"input":{"newerXY":"bad",\
"paths":["."]},"name":"matches filesystem type and newerXY: invalid newerXY","tool":"find",\
"expect":{"error":"invalid"}},{"input":{"mmin":"-1","paths":["."]},"name":"supports age, empty, \
permission, link count and group predicates","tool":"find","expect":{"check":{"$check":2}}},\
{"input":{"mmin":"+1","paths":["."]},"name":"supports age, empty, permission, link count and group \
predicates: old minutes","tool":"find","expect":{"check":{"$check":3}}},{"input":{"empty":true,\
"paths":["."]},"name":"supports age, empty, permission, link count and group predicates: empty",\
"tool":"find","expect":{"before":{"$before":0},"check":{"$check":4}}},{"input":{"paths":["."],\
"perm":"640"},"name":"supports age, empty, permission, link count and group predicates: permission",\
"tool":"find","expect":{"before":{"$before":1},"check":{"$check":5}}},{"input":{"links":"-3",\
"paths":["."]},"name":"supports age, empty, permission, link count and group predicates: links below",\
"tool":"find","expect":{"check":{"$check":6}}},{"input":{"links":"2","paths":["."]},"name":"supports age, \
empty, permission, link count and group predicates: links exact","tool":"find",\
"expect":{"check":{"$check":7}}},{"input":{"group":"root","paths":["."]},"name":"supports age, empty, \
permission, link count and group predicates: root group","tool":"find","expect":{"check":{"$check":8}}},\
{"input":{"group":"definitely-not-a-group","paths":["."]},"name":"supports age, empty, permission, link \
count and group predicates: unknown group","tool":"find","expect":{"check":{"$check":9}}},\
{"input":{"fstype":{"$value":0},"paths":["."]},"name":"supports age, empty, permission, link count and \
group predicates: filesystem","tool":"find","expect":{"check":{"$check":10}}},\
{"input":{"fstype":"definitely-not-a-fs","paths":["."]},"name":"supports age, empty, permission, link \
count and group predicates: unknown filesystem","tool":"find","expect":{"check":{"$check":11}}},\
{"input":{"newerXY":"aa:reference","paths":["."]},"name":"supports newerXY time fields","tool":"find",\
"expect":{"before":{"$before":2},"check":{"$check":12}}},{"input":{"newerXY":"cc:reference",\
"paths":["."]},"name":"supports newerXY time fields: ctime","tool":"find",\
"expect":{"before":{"$before":3},"check":{"$check":13}}},{"input":{"newerXY":"BB:reference",\
"paths":["."]},"name":"supports newerXY time fields: birth","tool":"find",\
"expect":{"before":{"$before":4},"check":{"$check":14}}},{"input":{"name":"a.txt","paths":["."],\
"printf":{"$value":1}},"name":"formats printf output including timestamps and escapes","tool":"find",\
"expect":{"stdoutContains":"a.txt"}},{"input":{"name":"a.txt","paths":["."],"printf":"\\\\"},\
"name":"formats printf output including timestamps and escapes: trailing escape","tool":"find",\
"expect":{"stdoutContains":"\\\\"}},{"input":{"name":"link","paths":["."],"printf":"%l\\\\n"},\
"name":"formats printf output including timestamps and escapes: link target","tool":"find",\
"expect":{"stdoutContains":"a.txt"}}]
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
