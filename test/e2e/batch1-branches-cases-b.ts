import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  arHeader,
  cpioEntry,
  expectUptime,
  FAKE_DATE,
  seed,
  seedArchive,
} from './batch1-branches-support.js';
import {
  type BeforeHook,
  type CheckHook,
  decodeJsonCases,
} from '../json-cases.js';
import type { CaseContext, ToolCase } from '../cases.js';
import {
  namedKey146,
  namedKey163,
  namedKey76,
} from '../named-keys.js';
import { cpioRun } from './batch1-archive-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { localIso } from '../../src/tools/date.js';
import { mv } from '../magic-numbers.js';

/** CASES_B branch cases. */
const Q1: string = `
[{"input":{"left":"empty1","right":"empty2"},"name":"covers dd limits and comm read failures: comm \
compares empty files","tool":"comm","expect":{"before":{"$before":0},"stdoutEquals":""}},{"input":{},\
"name":"covers date defaults, findmnt headers and uptime durations: date defaults to ISO output",\
"tool":"date","expect":{"check":{"$check":0},"stdoutMatches":{"$regexp":["^\\\\d{4}-\\\\d{2}-\\\\d{2}T",\
"u"]}}},{"input":{},"name":"covers date defaults, findmnt headers and uptime durations: findmnt prints \
the default header","tool":"findmnt","expect":{"check":{"$check":1},"stdoutContains":"TARGET SOURCE \
FSTYPE OPTIONS"}},{"input":{"archive":"blank.a","mode":"list"},"name":"skips symbol tables and defaults \
blank ar fields: ar lists a blank member header","tool":"ar","expect":{"before":{"$before":1},\
"stdoutEquals":"b.txt\\n"}},{"input":{"archive":"blank.a","mode":"extract"},"name":"skips symbol tables \
and defaults blank ar fields: ar extracts a blank member header","tool":"ar",\
"expect":{"before":{"$before":2},"metadata":{"extracted":{"$value":0}}}},{"input":{"archive":"trunc.a",\
"mode":"list"},"name":"rejects truncated and unsafe ar archives: ar rejects a truncated member",\
"tool":"ar","expect":{"before":{"$before":3},"error":"archive"}},{"input":{"archive":"evil.a",\
"mode":"extract"},"name":"rejects truncated and unsafe ar archives: ar rejects a traversal member",\
"tool":"ar","expect":{"before":{"$before":4},"error":"archive"}},{"input":{"archive":"short.cpio",\
"mode":"list"},"name":"handles cpio truncation, bad magic and unsafe members: cpio rejects a truncated \
header","tool":"cpio","expect":{"before":{"$before":5},"error":"archive"}},{"input":{"archive":"bad.cpio",\
"mode":"list"},"name":"handles cpio truncation, bad magic and unsafe members: cpio rejects bad magic",\
"tool":"cpio","expect":{"before":{"$before":6},"error":"archive"}},{"input":{"archive":"evil.cpio",\
"directory":"out","mode":"extract"},"name":"handles cpio truncation, bad magic and unsafe members: cpio \
rejects a traversal member","tool":"cpio","expect":{"before":{"$before":7},"error":"archive"}},\
{"input":{"archive":"stdin.cpio","mode":"list"},"name":"handles cpio truncation, bad magic and unsafe \
members: cpio lists a member created from stdin","tool":"cpio","expect":{"before":{"$before":8},\
"stdoutEquals":"stdin\\n"}},{"input":{"archive":"plain.cpio","mode":"list"},"name":"handles cpio \
truncation, bad magic and unsafe members: cpio lists a member created from paths","tool":"cpio",\
"expect":{"before":{"$before":9},"stdoutEquals":"file\\n"}},{"input":{"archive":"plain.cpio",\
"mode":"extract"},"name":"handles cpio truncation, bad magic and unsafe members: cpio extracts a plain \
member","tool":"cpio","expect":{"before":{"$before":10},"metadata":{"extracted":{"$value":0}}}}]
`;
const blankHeader = arHeader(
  'b.txt',
  mv('magic0'),
  { ...{ gid: '', mode: '' }, ...{ mtime: '', uid: '' } },
);
const blankArchive = seedArchive('blank.a', [
  '!<arch>\n',
  arHeader('/', mv('magic0')),
  blankHeader,
]);
const seedStdinCpio = async ({ sb }: DeepReadonly<CaseContext>): Promise<void> => {
  const request: Record<string, unknown> = { ...{ archive: 'stdin.cpio', input: 'x' }, mode: 'create' };
  await cpioRun(sb, request);
};
const seedPlainCpio = async ({ root, sb }: DeepReadonly<CaseContext>): Promise<void> => {
  await fs.writeFile(path.join(root, 'file'), 'x');
  const request: Record<string, unknown> = { ...{ archive: 'plain.cpio', mode: 'create' }, paths: ['file'] };
  await cpioRun(sb, request);
};
const Q1B: readonly BeforeHook[] = [
  seed({ empty1: '', empty2: '' }),
  blankArchive,
  blankArchive,
  seed({ [namedKey163]: `!<arch>\n${arHeader('a', mv('magic99'))}` }),
  seedArchive('evil.a', ['!<arch>\n', arHeader('../evil', mv('magic0'))]),
  seed({ [namedKey146]: '070701' }),
  seed({ [namedKey76]: Buffer.alloc(mv('magic110'), mv('magic0x20')) }),
  seedArchive('evil.cpio', [cpioEntry('../evil'), cpioEntry('TRAILER!!!')]),
  seedStdinCpio,
  seedPlainCpio,
  seedPlainCpio,
];
const Q1C: readonly CheckHook[] = [
  (): void => {
    expect(localIso(FAKE_DATE)).toBe('2020-01-02T03:04:05-02:00');
  },
  expectUptime,
];
const Q1V: readonly unknown[] = [mv('magic1')];
const Q1H = { ...{ before: Q1B, check: Q1C }, ...{ values: Q1V } };
export const CASES_B: readonly ToolCase[] = decodeJsonCases(Q1, Q1H);
