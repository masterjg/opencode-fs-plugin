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

const FIXTURES: readonly [
  string,
  string,
  string,
  string,
  string,
  string,
] = [
  'eyJkZXNjcmlwdGlvbiI6IngiLCJtdXRhdGVzIjpmYWxzZSwibmFtZSI6IngiLCJwaXBlYWJsZSI6InNpZGV3YXlzIn0=',
  'eyJkZXNjcmlwdGlvbiI6MCwibXV0YXRlcyI6ZmFsc2UsIm5hbWUiOiJ4IiwicGlwZWFibGUiOiJzb3VyY2UifQ==',
  'eyJwYXR0ZXJuUHJvcGVydGllcyI6e30sInR5cGUiOiJvYmplY3QifQ==',
  'ITxhcmNoPgphLyAgICAgICAgICAgICAgICAgICAgICAgICAwICAgICAwICAgICAwICAgICA2NDQgICAgICAgICAgYAo=',
  'ITxhcmNoPgphLyAgICAgICAgICAgICAgICAgICAgICAgICAwICAgICAwICAgICAwICAgICA2NDQgICAgICAgYmFkYAo=',
  'ITxhcmNoPgphLyAgICAgICAgICAgICAgICAgICAgICAgICAwICAgICAwICAgICAwICAgICA4ODggICAgICAgICAwYAo=',
];
const [
  BAD_PIPE_META,
  BAD_FIELDS_META,
  EMPTY_PATTERN,
  BAD_BLANK_AR,
  BAD_SIZE_AR,
  BAD_MODE_AR,
] = FIXTURES;

/** Checks one malformed ar archive error message. */
const expectArError = function expectArError(data: string, message: string): void {
  expect(() => decodeAr(Buffer.from(data, 'base64'))).toThrow(message);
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
  expect(decodeSchema('eyJ0eXBlIjoib2JqZWN0In0=')).toBeDefined();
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
  expectArError(BAD_BLANK_AR, 'Invalid ar size field.');
  expectArError(BAD_SIZE_AR, 'Invalid ar size field.');
  expectArError(BAD_MODE_AR, 'Invalid ar mode field.');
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
