import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  describe,
  expect,
  it,
} from 'vitest';
import { makeSandbox, runSpec } from '../helpers.js';
import { TWO, ZERO } from '../../src/core/numbers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NUMBER_15 } from '../numbers.js';
import type { Sandbox } from '../../src/core/sandbox.js';
import { statTool } from '../../src/tools/stat.js';

interface StatInput {
  filesystem?: boolean;
  follow?: boolean;
  format?: string;
  path?: string;
  paths?: readonly string[];
  terse?: boolean;
}

interface Fixture {
  readonly root: string;
  readonly sb: Sandbox;
}
interface BaseRow {
  readonly name: string;
}
interface TokenRow extends BaseRow {
  readonly format: string;
  readonly kind: 'tokens';
}
interface EscapeRow extends BaseRow {
  readonly expected: string;
  readonly format: string;
  readonly kind: 'escape';
}
interface TerseRow extends BaseRow {
  readonly fields: number;
  readonly kind: 'terse';
}
type Row = TokenRow | EscapeRow | TerseRow;

const tokenRow = (name: string, format: string): TokenRow => ({
  format,
  kind: 'tokens',
  name,
});
const escapeRow = (name: string, [expected, format]: readonly [string, string]): EscapeRow => ({
  expected,
  format,
  kind: 'escape',
  name,
});
const terseRow = (name: string, fields: number): TerseRow => ({
  fields,
  kind: 'terse',
  name,
});

const ROWS: readonly Row[] = [
  tokenRow('formats mount point, raw mode, device and birth-time tokens', '%n|%m|%r|%f|%w|%W|%C|%L'),
  escapeRow('decodes escapes in the format string', ['x\ty\\', 'x\\ty\\']),
  escapeRow('keeps unknown escapes literal', ['x\\qy', 'x\\qy']),
  terseRow('supports terse output', NUMBER_15),
];
const runStat = async (input: DeepReadonly<StatInput>, sb: DeepReadonly<Sandbox>): Promise<string> => (await runSpec(
  statTool,
  input,
  sb,
)).result.stdout.toString();

const checkRow = async (
  row: DeepReadonly<Row>,
  made: DeepReadonly<Fixture>,
  target: string,
): Promise<void> => {
  if (row.kind === 'tokens') {
    const text: string = await runStat({ format: row.format, paths: ['a', 'a'] }, made.sb);
    expect(text).toContain(target);
    expect(text).toContain('|?|');
    expect(text.split('\n')).toHaveLength(TWO);
    return;
  }
  if (row.kind === 'escape') {
    expect(await runStat({ format: row.format, paths: ['a'] }, made.sb)).toBe(row.expected);
    return;
  }
  const fields: string[] = (await runStat({ paths: ['a'], terse: true }, made.sb)).trim()
    .split(' ');
  expect(fields[ZERO]).toBe('a');
  expect(fields.length).toBe(row.fields);
};

describe('stat parity tokens', (): void => {
  it.each(ROWS)('$name', async (row: Row): Promise<void> => {
    const made: Fixture = await makeSandbox('fs-stat-parity-');
    const target: string = path.join(made.root, 'a');
    await fs.writeFile(target, 'hello');
    await checkRow(
      row,
      made,
      target,
    );
  });
});
