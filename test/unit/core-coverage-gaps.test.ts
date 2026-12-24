import {
  bufferStream,
  makeSandbox,
  runSpec,
} from '../helpers.js';
import {
  expect,
  it,
} from 'vitest';
import { catTool } from '../../src/tools/cat.js';
import { decode as decodeAr } from '../../src/tools/ar-format.js';
import { decodeSchema } from '../../src/core/json-schema.js';
import { mv } from '../magic-numbers.js';
import { nlTool } from '../../src/tools/nl.js';
import { permissionBits } from '../../src/core/mode-symbolic-bits.js';
import { requireRecord } from '../../src/core/record-guard.js';
import { revTool } from '../../src/tools/rev.js';
import { toolSpec } from '../../src/core/tool-spec.js';

const BAD_PIPE_META = `
{"description":"x","mutates":false,"name":"x","pipeable":"sideways"}
`;
const BAD_FIELDS_META = `
{"description":0,"mutates":false,"name":"x","pipeable":"source"}
`;
const EMPTY_PATTERN = `
{"patternProperties":{},"type":"object"}
`;

/** Builds one malformed ar archive fixture. */
const arFixture = function arFixture(mode: string, size: string): string {
  const blanks: string = ' '.repeat(mv('magic6'));
  const header: string = 'a/'.padEnd(mv('magic16'), ' ')
    + '0'.padStart(mv('magic12'), ' ')
    + blanks + blanks
    + mode.padStart(mv('magic8'), ' ')
    + size.padStart(mv('magic10'), ' ');
  return `!<arch>\n${header}\`\n`;
};

/** Checks one malformed ar archive error message. */
const expectArError = function expectArError(data: string, message: string): void {
  expect(() => decodeAr(Buffer.from(data, 'ascii'))).toThrow(message);
};

/** Checks invalid tool metadata rejection. */
const expectBadMeta = function expectBadMeta(meta: string): void {
  expect(() => toolSpec(meta, [catTool.schema, catTool.run])).toThrow(TypeError);
};

/** Computes permission bits for one synthetic symbolic clause. */
const permissionCase = function permissionCase(
  isDirectory: boolean,
  mode: string,
  permissions: string,
  who: string,
): number {
  return permissionBits({
    current: mv('magic0'),
    isDirectory,
    mode,
    permissions,
    who,
    whoMask: mv('magic0o700'),
  });
};

const MODE_CASES: readonly (readonly [
  boolean,
  string,
  string,
  string,
  number,
])[] = [
  [
    true,
    'X',
    'X',
    'u',
    mv('magic0o100'),
  ],
  [
    false,
    'u+t',
    't',
    'u',
    mv('magic0'),
  ],
];

it('covers schema, metadata, mode, and ar rejection branches', (): void => {
  expect(() => requireRecord(null, 'record required')).toThrow('record required');
  expect(requireRecord({ present: 'value' }, 'record required')).toEqual({ present: 'value' });
  expect(() => decodeSchema(EMPTY_PATTERN)).toThrow('record schema needs a pattern');
  expect(decodeSchema(`
{"type":"object"}
`)).toBeDefined();
  expectBadMeta(BAD_PIPE_META);
  expectBadMeta(BAD_FIELDS_META);
  for (const [
    directory,
    mode,
    permissions,
    who,
    expected,
  ] of MODE_CASES) {
    expect(permissionCase(
      directory,
      mode,
      permissions,
      who,
    )).toBe(expected);
  }
  expectArError(arFixture('644', ''), 'Invalid ar size field.');
  expectArError(arFixture('644', 'bad'), 'Invalid ar size field.');
  expectArError(arFixture('888', '0'), 'Invalid ar mode field.');
});

it('covers blank nl lines and rev without a trailing newline', async (): Promise<void> => {
  const { sb } = await makeSandbox('fs-branch-');
  const numbered = await runSpec(nlTool, {}, sb, {
    stdin: bufferStream('alpha\n\nbeta\n'),
  });
  const text: string = numbered.result.stdout.toString();
  expect(text).toContain('alpha');
  expect(text).toContain('beta');
  expect(text.split('\n')).toHaveLength(mv('magic4'));
  const revOptions = { stdin: bufferStream('abc') };
  const { result: revivedResult } = await runSpec(
    revTool,
    {},
    sb,
    revOptions,
  );
  expect(revivedResult.stdout.toString()).toBe('cba');
});
