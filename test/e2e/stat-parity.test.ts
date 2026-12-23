import * as fs from 'node:fs/promises';
import * as path from 'node:path';
import {
  describe,
  expect,
  it,
} from 'vitest';
import {
  magic0,
  magic15,
  magic2,
} from '../magic-numbers.js';
import {
  makeSandbox,
  runSpec,
  type RunSpecResult,
} from '../helpers.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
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

const ROWS: readonly Row[] = [
  {
    format: '%n|%m|%r|%f|%w|%W|%C|%L',
    kind: 'tokens',
    name: 'formats mount point, raw mode, device and birth-time tokens',
  },
  {
    expected: 'x\ty\\',
    format: 'x\\ty\\',
    kind: 'escape',
    name: 'decodes escapes in the format string',
  },
  {
    expected: 'x\\qy',
    format: 'x\\qy',
    kind: 'escape',
    name: 'keeps unknown escapes literal',
  },
  {
    fields: magic15,
    kind: 'terse',
    name: 'supports terse output',
  },
];

/**
 * Checks a token-format stat row.
 *
 * @param row - Token row.
 * @param made - Sandbox fixture.
 * @param target - Absolute target path.
 */
const expectTokens = async function expectTokens(
  row: DeepReadonly<TokenRow>,
  made: DeepReadonly<Fixture>,
  target: string,
): Promise<void> {
  const result: RunSpecResult<StatInput> = await runSpec(
    statTool,
    { format: row.format, paths: ['a', 'a'] },
    made.sb,
  );
  const text: string = result.result.stdout.toString();
  expect(text).toContain(target);
  expect(text).toContain('|?|');
  expect(text.split('\n')).toHaveLength(magic2);
};

/**
 * Checks an escape-format stat row.
 *
 * @param row - Escape row.
 * @param made - Sandbox fixture.
 */
const expectEscape = async function expectEscape(
  row: DeepReadonly<EscapeRow>,
  made: DeepReadonly<Fixture>,
): Promise<void> {
  const result: RunSpecResult<StatInput> = await runSpec(
    statTool,
    { format: row.format, paths: ['a'] },
    made.sb,
  );
  expect(result.result.stdout.toString()).toBe(row.expected);
};

/**
 * Checks a terse-output stat row.
 *
 * @param row - Terse row.
 * @param made - Sandbox fixture.
 */
const expectTerse = async function expectTerse(
  row: DeepReadonly<TerseRow>,
  made: DeepReadonly<Fixture>,
): Promise<void> {
  const result: RunSpecResult<StatInput> = await runSpec(
    statTool,
    { paths: ['a'], terse: true },
    made.sb,
  );
  const fields: string[] = result.result.stdout.toString().trim()
    .split(' ');
  expect(fields[magic0]).toBe('a');
  expect(fields.length).toBe(row.fields);
};

describe('stat parity tokens', (): void => {
  it.each(ROWS)('$name', async (row: Row): Promise<void> => {
    const made: Fixture = await makeSandbox('fs-stat-parity-');
    const target: string = path.join(made.root, 'a');
    await fs.writeFile(target, 'hello');
    if (row.kind === 'tokens') {
      await expectTokens(
        row,
        made,
        target,
      );
    } else if (row.kind === 'escape') {
      await expectEscape(row, made);
    } else {
      await expectTerse(row, made);
    }
  });
});
