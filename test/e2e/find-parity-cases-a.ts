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
[{"input":{"lname":"*.txt","paths":["."]},"name":"matches symlink targets and full-path regexes",\
"tool":"find","expect":{"check":{"$check":0}}},{"input":{"ilname":"A.TXT","paths":["."]},"name":"matches \
symlink targets and full-path regexes: ilname","tool":"find","expect":{"check":{"$check":1}}},\
{"input":{"lname":"*.none","paths":["."]},"name":"matches symlink targets and full-path regexes: lname \
miss","tool":"find","expect":{"check":{"$check":2}}},{"input":{"ilname":"*.none","paths":["."]},\
"name":"matches symlink targets and full-path regexes: ilname miss","tool":"find",\
"expect":{"check":{"$check":3}}},{"input":{"paths":["."],"regex":"a\\\\.txt$"},"name":"matches symlink \
targets and full-path regexes: regex","tool":"find","expect":{"check":{"$check":4}}},\
{"input":{"iregex":"A\\\\.TXT$","paths":["."]},"name":"matches symlink targets and full-path regexes: \
iregex","tool":"find","expect":{"check":{"$check":5}}},{"input":{"paths":["."],"uid":{"$value":0}},\
"name":"matches owners, groups, links, inodes and same-file","tool":"find",\
"expect":{"check":{"$check":6}}},{"input":{"gid":{"$value":1},"paths":["."]},"name":"matches owners, \
groups, links, inodes and same-file: gid","tool":"find","expect":{"check":{"$check":7}}},\
{"input":{"paths":["."],"user":{"$value":2}},"name":"matches owners, groups, links, inodes and same-file: \
user name","tool":"find","expect":{"check":{"$check":8}}},{"input":{"group":{"$value":3},"paths":["."]},\
"name":"matches owners, groups, links, inodes and same-file: numeric group","tool":"find",\
"expect":{"check":{"$check":9}}},{"input":{"paths":["."],"user":"definitely-not-a-user"},"name":"matches \
owners, groups, links, inodes and same-file: unknown user","tool":"find",\
"expect":{"check":{"$check":10}}},{"input":{"links":"+1","paths":["."]},"name":"matches owners, groups, \
links, inodes and same-file: links","tool":"find","expect":{"check":{"$check":11}}},\
{"input":{"paths":["."]},"name":"matches owners, groups, links, inodes and same-file: inode",\
"tool":"find","expect":{"check":{"$check":12}}},{"input":{"paths":["."],"samefile":"a.txt"},\
"name":"matches owners, groups, links, inodes and same-file: samefile","tool":"find",\
"expect":{"check":{"$check":13}}},{"input":{"fstype":"tmpfs","paths":["."]},"name":"matches filesystem \
type and newerXY","tool":"find","expect":{"check":{"$check":14}}},{"input":{"newerXY":"mm:reference",\
"paths":["."]},"name":"matches filesystem type and newerXY: reference mtime","tool":"find",\
"expect":{"before":{"$before":0},"check":{"$check":15}}},{"input":{"paths":["."],"size":"+1c","type":"f"},\
"name":"matches filesystem type and newerXY: size bytes","tool":"find","expect":{"check":{"$check":16}}},\
{"input":{"paths":["."],"size":"-10w","type":"f"},"name":"matches filesystem type and newerXY: size \
words","tool":"find","expect":{"check":{"$check":17}}},{"input":{"paths":["."],"size":"1b","type":"f"},\
"name":"matches filesystem type and newerXY: size blocks","tool":"find","expect":{"check":{"$check":18}}}]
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
