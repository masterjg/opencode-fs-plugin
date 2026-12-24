import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  defineBatchSuite,
  fileHook,
  repeatHooks,
  writeHook,
} from './batch1-suite.js';
import { memberArchive, setup } from './batch1-archive-support.js';
import type { BeforeHook } from '../json-cases.js';
import { mv } from '../magic-numbers.js';

const writeLongName = fileHook('this-name-is-way-too-long-for-ar.txt', 'x');

const writePlain = writeHook({ plain: 'not an ar' });

const writeCorrupt = writeHook({ corrupt: `!<arch>\n${'x'.repeat(mv('magic60'))}` });

const Q1: string = `
{"title":"archive tools","cases":[{"input":{"archive":"lib.a","mode":"create","paths":["a.txt","b.txt"]},\
"name":"ar creates, lists and extracts members: create","tool":"ar","expect":{"before":{"$before":0},\
"metadata":{"members":["a.txt","b.txt"]}}},{"input":{"archive":"lib.a","mode":"list"},"name":"ar creates, \
lists and extracts members: list","tool":"ar","expect":{"before":{"$before":1},\
"stdoutEquals":"a.txt\\nb.txt\\n"}},{"input":{"archive":"lib.a","directory":"out","mode":"extract"},\
"name":"ar creates, lists and extracts members: extract","tool":"ar","expect":{"before":{"$before":2},\
"file":{"content":"alpha\\n","path":"out/a.txt"},"metadata":{"extracted":{"$value":0}}}},\
{"input":{"archive":"lib.a","members":["b.txt"],"mode":"list"},"name":"ar creates, lists and extracts \
members: filtered list","tool":"ar","expect":{"before":{"$before":3},"stdoutEquals":"b.txt\\n"}},\
{"input":{"archive":"lib.a","directory":"one","members":["a.txt"],"mode":"extract"},"name":"ar creates, \
lists and extracts members: filtered extract","tool":"ar","expect":{"before":{"$before":4},\
"metadata":{"extracted":{"$value":1}}}},{"input":{"archive":"bad.a","mode":"create",\
"paths":["this-name-is-way-too-long-for-ar.txt"]},"name":"ar rejects long names, directories and corrupt \
archives: long name","tool":"ar","expect":{"before":{"$before":5},"error":"invalid"}},\
{"input":{"archive":"bad.a","mode":"create","paths":["dir"]},"name":"ar rejects long names, directories \
and corrupt archives: directory","tool":"ar","expect":{"before":{"$before":6},"error":"not-file"}},\
{"input":{"archive":"bad.a","mode":"create"},"name":"ar rejects long names, directories and corrupt \
archives: missing paths","tool":"ar","expect":"invalid"},{"input":{"archive":"plain","mode":"list"},\
"name":"ar rejects long names, directories and corrupt archives: plain text","tool":"ar",\
"expect":{"before":{"$before":7},"error":"archive"}},{"input":{"archive":"corrupt","mode":"list"},\
"name":"ar rejects long names, directories and corrupt archives: corrupt header","tool":"ar",\
"expect":{"before":{"$before":8},"error":"archive"}}]}
`;
const Q1B: readonly BeforeHook[] = [
  ...repeatHooks(memberArchive, mv('magic5')),
  writeLongName,
  async ({ root }): Promise<void> => {
    await fs.mkdir(path.join(root, 'dir'));
  },
  writePlain,
  writeCorrupt,
];
const Q1V: readonly unknown[] = [mv('magic2'), mv('magic1')];
defineBatchSuite(Q1, { ...{ before: Q1B, setup }, ...{ values: Q1V } });
