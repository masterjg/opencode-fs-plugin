import {
  bufferStream,
  makeSandbox,
  runSpec,
} from '../helpers.js';
import {
  EIGHT,
  FOUR,
  NUMBER_64,
  SIX,
  SIXTEEN,
  TEN,
  TWELVE,
  ZERO,
} from '../../src/core/numbers.js';
import { expect, it } from 'vitest';
import { decode as decodeAr } from '../../src/tools/ar-format.js';
import { nlTool } from '../../src/tools/nl.js';
import { OCTAL_700 } from '../../src/core/numbers-base.js';
import { permissionBits } from '../../src/core/mode-symbolic-bits.js';
import { revTool } from '../../src/tools/rev.js';

/** Builds one malformed ar archive fixture. */
const arFixture = function arFixture(mode: string, size: string): string {
  const blanks: string = ' '.repeat(SIX);
  const header: string = 'a/'.padEnd(SIXTEEN, ' ')
    + '0'.padStart(TWELVE, ' ')
    + blanks + blanks
    + mode.padStart(EIGHT, ' ')
    + size.padStart(TEN, ' ');
  return `!<arch>\n${header}\`\n`;
};

/** Checks one malformed ar archive error message. */
const expectArError = function expectArError(data: string, message: string): void {
  expect(() => decodeAr(Buffer.from(data, 'ascii'))).toThrow(message);
};

/** Computes permission bits for one synthetic symbolic clause. */
const permissionCase = function permissionCase(
  isDirectory: boolean,
  mode: string,
  permissions: string,
  who: string,
): number {
  return permissionBits({
    current: ZERO,
    isDirectory,
    mode,
    permissions,
    who,
    whoMask: OCTAL_700,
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
    NUMBER_64,
  ],
  [
    false,
    'u+t',
    't',
    'u',
    ZERO,
  ],
];

it('covers record, mode, and ar rejection branches', (): void => {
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
  expect(text.split('\n')).toHaveLength(FOUR);
  const revOptions = { stdin: bufferStream('abc') };
  const { result: revivedResult } = await runSpec(
    revTool,
    {},
    sb,
    revOptions,
  );
  expect(revivedResult.stdout.toString()).toBe('cba');
});
