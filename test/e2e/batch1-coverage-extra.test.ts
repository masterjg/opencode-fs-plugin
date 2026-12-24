import type {
  BeforeHook,
  CheckHook,
} from '../json-cases.js';
import { defineBatchSuite, repeatHooks } from './batch1-suite.js';
import { FIXTURES, setup } from './batch1-coverage-support.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';

const Q1: string = `
{"title":"option and error branches","cases":[{"input":{"format":"date","utc":true,"value":"@0"},\
"name":"covers date styles, ps misses and chown non-directories: utc date","tool":"date",\
"expect":{"stdoutContains":"1970"}},{"input":{"format":"date","value":"@0"},"name":"covers date styles, \
ps misses and chown non-directories: local date","tool":"date","expect":{"check":{"$check":0}}},\
{"input":{"command":"definitely-not-running-xyz"},"name":"covers date styles, ps misses and chown \
non-directories: ps miss","tool":"ps","expect":{"metadata":{"processes":{"$value":0}}}},\
{"input":{"paths":["file"],"recursive":true,"uid":{"$value":1}},"name":"covers date styles, ps misses and \
chown non-directories: chown recursive","tool":"chown","expect":{"before":{"$before":0},\
"metadata":{"changed":{"$value":2}}}},{"input":{"paths":["/"],"quiet":true},"name":"covers mount, split \
and dd edge paths: mountpoint","tool":"mountpoint","expect":{"exitCode":{"$value":0}}},\
{"input":{"noHeader":true,"paths":["/tmp"]},"name":"covers mount, split and dd edge paths: findmnt",\
"tool":"findmnt","expect":{"check":{"$check":1}}},{"input":{"input":"data","lines":{"$value":2}},\
"name":"covers mount, split and dd edge paths: split default prefix","tool":"split",\
"expect":{"before":{"$before":1},"metadata":{"files":["xaa","xab"]}}},{"input":{"lines":{"$value":2},\
"prefix":"p"},"name":"covers mount, split and dd edge paths: split stdin","tool":"split",\
"expect":{"metadata":{"chunks":{"$value":3}},"stdin":"1\\n2\\n"}},{"input":{"blockSize":{"$value":3},\
"count":{"$value":2},"input":"data","seek":{"$value":2}},"name":"covers mount, split and dd edge paths: \
dd seek","tool":"dd","expect":{"before":{"$before":2},"check":{"$check":2}}},\
{"input":{"blockSize":{"$value":4},"input":"data","skip":{"$value":5}},"name":"covers mount, split and dd \
edge paths: dd past end","tool":"dd","expect":{"before":{"$before":3},"metadata":{"bytes":{"$value":0}}}},\
{"input":{"input":"missing"},"name":"covers mount, split and dd edge paths: dd missing input","tool":"dd",\
"expect":"not-found"},{"input":{},"name":"covers default sync and verbose cpio extraction: sync",\
"tool":"sync","expect":{"before":{"$before":4},"metadata":{"synced":{"$value":2}}}},\
{"input":{"archive":"a.cpio","directory":"out","mode":"extract","verbose":true},"name":"covers default \
sync and verbose cpio extraction: cpio verbose extract","tool":"cpio","expect":{"before":{"$before":5},\
"stdoutEquals":"m\\n"}}]}
`;
const seedData = FIXTURES.one('data', 'a\nb\n');
const Q1B: readonly BeforeHook[] = [
  FIXTURES.one('file', 'x'),
  ...repeatHooks(seedData, mv('magic3')),
  FIXTURES.one('seed', 'x'),
  FIXTURES.archive,
];
const Q1C: readonly CheckHook[] = [
  (result): void => expect(result.result.stdout.toString().length).toBeGreaterThan(mv('magic0')),
  (result): void => expect(result.result.metadata.mounts).toBeGreaterThanOrEqual(mv('magic0')),
  (result): void => {
    expect(result.result.stdout.subarray(mv('magic0'), mv('magic2'))).toEqual(Buffer.alloc(mv('magic2')));
  },
];
const UID: number = process.getuid?.() ?? mv('magic0');
const Q1V: readonly unknown[] = [
  ...[...[mv('magic0'), UID], ...[mv('magic1'), mv('magic2')]],
  ...[mv('magic4'), mv('magic10')],
];
defineBatchSuite(Q1, { ...{ before: Q1B, check: Q1C }, ...{ setup, values: Q1V } });
