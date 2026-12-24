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
  W3siaW5wdXQiOnsiaW5wdXQiOiJhXG5iXG4iLCJzdGFnZXMiOlt7InRvb2wiOiJyZXYifSx7InRvb2wiOiJ0YWMifV19LCJuYW1l
  IjoiY2hhaW5zIHJldiBhbmQgdGFjIiwidG9vbCI6InBpcGUiLCJleHBlY3QiOnsic3Rkb3V0RXF1YWxzIjoiYlxuYVxuIn19LHsi
  aW5wdXQiOnsiaW5wdXQiOiJhXG5iXG4iLCJzdGFnZXMiOlt7ImFyZ3MiOnsic2VwYXJhdG9yIjoiOiIsIndpZHRoIjp7IiR2YWx1
  ZSI6MH19LCJ0b29sIjoibmwifSx7ImFyZ3MiOnsid2lkdGgiOnsiJHZhbHVlIjoxfX0sInRvb2wiOiJmb2xkIn1dfSwibmFtZSI6
  ImNoYWlucyBubCBhbmQgZm9sZCIsInRvb2wiOiJwaXBlIiwiZXhwZWN0Ijp7InN0ZG91dENvbnRhaW5zIjoiIDE6YSJ9fSx7Imlu
  cHV0Ijp7ImlucHV0IjoiaGVsbG8iLCJzdGFnZXMiOlt7ImFyZ3MiOnsid3JhcCI6eyIkdmFsdWUiOjJ9fSwidG9vbCI6ImJhc2U2
  NCJ9XX0sIm5hbWUiOiJlbmNvZGVzIGJhc2U2NCIsInRvb2wiOiJwaXBlIiwiZXhwZWN0Ijp7InN0ZG91dEVxdWFscyI6ImFHVnNi
  Rzg9XG4ifX0seyJpbnB1dCI6eyJpbnB1dCI6ImFHVnNiRzg9Iiwic3RhZ2VzIjpbeyJhcmdzIjp7ImRlY29kZSI6dHJ1ZX0sInRv
  b2wiOiJiYXNlNjQifV19LCJuYW1lIjoiZGVjb2RlcyBiYXNlNjQiLCJ0b29sIjoicGlwZSIsImV4cGVjdCI6eyJzdGRvdXRFcXVh
  bHMiOiJoZWxsbyJ9fSx7ImlucHV0Ijp7InN0YWdlcyI6W3siYXJncyI6eyJwYXRocyI6WyJkYXRhIl19LCJ0b29sIjoiY2F0In0s
  eyJhcmdzIjp7IndpZHRoIjp7IiR2YWx1ZSI6M319LCJ0b29sIjoib2QifSx7ImFyZ3MiOnsicGF0dGVybiI6ImhlbGxvIn0sInRv
  b2wiOiJncmVwIn1dfSwibmFtZSI6ImR1bXBzIGJpbmFyeSB0ZXh0IHRocm91Z2ggb2QgYW5kIGdyZXAiLCJ0b29sIjoicGlwZSIs
  ImV4cGVjdCI6eyJiZWZvcmUiOnsiJGJlZm9yZSI6MH0sInN0ZG91dENvbnRhaW5zIjoiaGVsbG8ifX0seyJpbnB1dCI6eyJzdGFn
  ZXMiOlt7ImFyZ3MiOnsicGF0aHMiOlsiZGF0YSJdfSwidG9vbCI6ImNhdCJ9LHsiYXJncyI6eyJtaW5MZW5ndGgiOnsiJHZhbHVl
  Ijo0fX0sInRvb2wiOiJzdHJpbmdzIn1dfSwibmFtZSI6ImV4dHJhY3RzIHN0cmluZ3MiLCJ0b29sIjoicGlwZSIsImV4cGVjdCI6
  eyJiZWZvcmUiOnsiJGJlZm9yZSI6MX0sInN0ZG91dEVxdWFscyI6ImhlbGxvXG53b3JsZFxuIn19LHsiaW5wdXQiOnsic3RhZ2Vz
  IjpbeyJhcmdzIjp7InBhdGhzIjpbInNvdXJjZSJdfSwidG9vbCI6ImNhdCJ9LHsiYXJncyI6eyJibG9ja1NpemUiOnsiJHZhbHVl
  IjoxfSwiY291bnQiOnsiJHZhbHVlIjo1fX0sInRvb2wiOiJkZCJ9XX0sIm5hbWUiOiJmZWVkcyBkZCIsInRvb2wiOiJwaXBlIiwi
  ZXhwZWN0Ijp7ImJlZm9yZSI6eyIkYmVmb3JlIjoyfSwic3Rkb3V0RXF1YWxzIjoiMDEyMyJ9fSx7ImlucHV0Ijp7InN0YWdlcyI6
  W3siYXJncyI6eyJwYXRocyI6WyJsb2ciXX0sInRvb2wiOiJjYXQifSx7ImFyZ3MiOnsiYXJjaGl2ZSI6InN0cmVhbS5jcGlvIiwi
  bWVtYmVyIjoibG9nIiwibW9kZSI6ImNyZWF0ZSJ9LCJ0b29sIjoiY3BpbyJ9XX0sIm5hbWUiOiJmZWVkcyBjcGlvIiwidG9vbCI6
  InBpcGUiLCJleHBlY3QiOnsiYmVmb3JlIjp7IiRiZWZvcmUiOjN9LCJjaGVjayI6eyIkY2hlY2siOjB9fX1d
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
