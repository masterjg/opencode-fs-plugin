import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  type BeforeHook,
  type CheckHook,
  decodeJsonCases,
} from '../json-cases.js';
import { defineToolCases, type ToolCase } from '../cases.js';
import { repeatHooks, sandboxSetup } from './batch1-suite.js';
import { cpioRun } from './batch1-archive-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { expect } from 'vitest';
import { mv } from '../magic-numbers.js';
import type { RunSpecResult } from '../helpers.js';
import type { Sandbox } from '../../src/core/sandbox.js';

const setup = sandboxSetup('fs-batch1-pipe-');

type Context = DeepReadonly<{ root: string; sb: Sandbox }>;
type Hook = (context: Context) => Promise<void>;
type LoggedCheck = (result: DeepReadonly<RunSpecResult<never>>, context: Context) => Promise<void>;

/** Builds a fixture hook that writes one file. */
const fileFixture = function fileFixture(name: string, value: DeepReadonly<string | Buffer>): Hook {
  return async ({ root }: Context): Promise<void> => await fs.writeFile(path.resolve(root, name), value);
};

type FixtureEntry = (name: string, value: DeepReadonly<string | Buffer>) => Hook;

const FIXTURES: Readonly<Record<'file', FixtureEntry>> = {
  file: fileFixture,
};

const CHECKS: Readonly<Record<'logged', LoggedCheck>> = {
  logged: async (result, { sb }): Promise<void> => {
    expect(result).toBeDefined();
    const list: RunSpecResult<never> = await cpioRun(sb, { archive: 'stream.cpio', mode: 'list' });
    expect(list.result.stdout.toString()).toBe('log\n');
  },
};

const Q1: string = `
[{"input":{"input":"a\\nb\\n","stages":[{"tool":"rev"},{"tool":"tac"}]},"name":"chains rev and tac",\
"tool":"pipe","expect":{"stdoutEquals":"b\\na\\n"}},{"input":{"input":"a\\nb\\n",\
"stages":[{"args":{"separator":":","width":{"$value":0}},"tool":"nl"},{"args":{"width":{"$value":1}},\
"tool":"fold"}]},"name":"chains nl and fold","tool":"pipe","expect":{"stdoutContains":" 1:a"}},\
{"input":{"input":"hello","stages":[{"args":{"wrap":{"$value":2}},"tool":"base64"}]},"name":"encodes \
base64","tool":"pipe","expect":{"stdoutEquals":"aGVsbG8=\\n"}},{"input":{"input":"aGVsbG8=",\
"stages":[{"args":{"decode":true},"tool":"base64"}]},"name":"decodes base64","tool":"pipe",\
"expect":{"stdoutEquals":"hello"}},{"input":{"stages":[{"args":{"paths":["data"]},"tool":"cat"},\
{"args":{"width":{"$value":3}},"tool":"od"},{"args":{"pattern":"hello"},"tool":"grep"}]},"name":"dumps \
binary text through od and grep","tool":"pipe","expect":{"before":{"$before":0},\
"stdoutContains":"hello"}},{"input":{"stages":[{"args":{"paths":["data"]},"tool":"cat"},\
{"args":{"minLength":{"$value":4}},"tool":"strings"}]},"name":"extracts strings","tool":"pipe",\
"expect":{"before":{"$before":1},"stdoutEquals":"hello\\nworld\\n"}},\
{"input":{"stages":[{"args":{"paths":["source"]},"tool":"cat"},{"args":{"blockSize":{"$value":1},\
"count":{"$value":5}},"tool":"dd"}]},"name":"feeds dd","tool":"pipe","expect":{"before":{"$before":2},\
"stdoutEquals":"0123"}},{"input":{"stages":[{"args":{"paths":["log"]},"tool":"cat"},\
{"args":{"archive":"stream.cpio","member":"log","mode":"create"},"tool":"cpio"}]},"name":"feeds cpio",\
"tool":"pipe","expect":{"before":{"$before":3},"check":{"$check":0}}}]
`;
const dataHook = FIXTURES.file('data', Buffer.from('hello\0world\n'));
const Q1B: readonly BeforeHook[] = [
  ...repeatHooks(dataHook, mv('magic2')),
  FIXTURES.file('source', '0123456789'),
  FIXTURES.file('log', 'data\n'),
];
const Q1C: readonly CheckHook[] = [CHECKS.logged];
const Q1V: readonly unknown[] = [
  ...[...[mv('magic2'), mv('magic4')], ...[mv('magic0')]],
  ...[...[mv('magic8'), mv('magic5')], ...[mv('magic1')]],
];
const Q1H = { ...{ before: Q1B, check: Q1C }, ...{ values: Q1V } };
const PIPE_CASES = decodeJsonCases(Q1, Q1H);

const SUITES: readonly (readonly [string, readonly ToolCase[]])[] = [['new pipe stages', PIPE_CASES]];

for (const [title, cases] of SUITES) {
  defineToolCases(
    title,
    setup,
    cases,
  );
}
