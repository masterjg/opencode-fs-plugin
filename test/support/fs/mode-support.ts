import { DefaultFileModeCodec } from '@/core/fs/mode/default-file-mode-codec.js';
import { EIGHT } from '@/core/support/numbers/eight.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TestRuntime } from '@support/test-runtime.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

const parseOctal = function parseOctal(text: string): number {
  return Number.parseInt(text, EIGHT);
};

export type ParseCase = readonly [
  mode: string,
  base: number,
  isDirectory: boolean,
  expected: number,
];

export type UmaskParseCase = readonly [
  mode: string,
  base: number,
  isDirectory: boolean,
  umask: number,
  expected: number,
];

export type FormatCase = readonly [mode: number, expected: string];

export type InvalidCase = readonly [mode: string, throws: boolean];

/** Parsed octal mode constants shared by tests. */
export const MODE_644 = parseOctal('644');
export const MODE_666 = parseOctal('666');
export const MODE_755 = parseOctal('755');
export const MODE_777 = parseOctal('777');
export const MODE_1777 = parseOctal('1777');
export const MODE_2755 = parseOctal('2755');

/** Runs a mode codec test with a fresh runtime. */
export const withModeCodec = async function withModeCodec(
  run: (codec: Ro<DefaultFileModeCodec>, runtime: Ro<TestRuntime>) => void,
): Promise<void> {
  await withTestRuntime((runtime): void => {
    run(new DefaultFileModeCodec(runtime), runtime);
  });
};

/** Parses one colon-delimited symbolic mode fixture row. */
const parseRow = function parseRow(row: string): ParseCase {
  const [
    mode = '',
    base = '',
    execute = '',
    expected = '',
  ] = row.split(':');
  return [
    mode,
    parseOctal(base),
    execute === '1',
    parseOctal(expected),
  ];
};

const PARSE_TABLE = [
  '755:777:0:755',
  '2755:777:0:2755',
  'u+x,g-w,o=r:644:0:744',
  'a+x:644:0:755',
  'u=rwx,go=rx:600:0:755',
  'a+X:644:1:755',
  'a+X:644:0:644',
  'a+X:755:0:755',
  'u+s,g+s,+t:755:0:7755',
  'o+s:755:0:755',
  'a+t:755:0:1755',
  'o+t:755:0:1755',
  'u+t:755:0:755',
  '+s:755:0:6755',
  'u=:777:0:077',
];

/** Symbolic and octal parse cases with the default umask. */
export const PARSE_CASES: readonly ParseCase[] = PARSE_TABLE.map(parseRow);

/** Parse cases that explicitly set a umask. */
export const UMASK_PARSE_CASES: readonly UmaskParseCase[] = [
  [
    '+x',
    parseOctal('644'),
    false,
    parseOctal('022'),
    parseOctal('755'),
  ],
  [
    '+x',
    parseOctal('644'),
    false,
    parseOctal('077'),
    parseOctal('744'),
  ],
  [
    'a-w',
    parseOctal('666'),
    false,
    parseOctal('022'),
    parseOctal('444'),
  ],
];

const FORMAT_TABLE: readonly (readonly [string, string])[] = [
  ['100644', '-rw-r--r--'],
  ['40755', 'drwxr-xr-x'],
  ['120777', 'lrwxrwxrwx'],
  ['010644', 'prw-r--r--'],
  ['140644', 'srw-r--r--'],
  ['060644', 'brw-r--r--'],
  ['020644', 'crw-r--r--'],
  ['104755', '-rwsr-xr-x'],
  ['104644', '-rwSr--r--'],
  ['101777', '-rwxrwxrwt'],
  ['101776', '-rwxrwxrwT'],
  ['100222', '--w--w--w-'],
];

/** Formatting cases for all common mode type and special bits. */
export const FORMAT_CASES: readonly FormatCase[] = FORMAT_TABLE.map(
  ([mode, expected]: readonly [string, string]): FormatCase => [parseOctal(mode), expected],
);

/** Invalid mode strings and whether parsing must throw. */
export const INVALID_CASES: readonly InvalidCase[] = [
  ['', true],
  ['u+q', true],
  ['u', true],
  ['u+', false],
  ['u=rwx,', true],
  ['9999', true],
];

/** Safe-mode masking cases. */
export const SAFE_MODE_CASES: readonly (readonly [
mode: number,
umask: number,
expected: number,
])[] = [
  [
    parseOctal('666'),
    parseOctal('022'),
    parseOctal('644'),
  ],
  [
    parseOctal('777'),
    parseOctal('077'),
    parseOctal('700'),
  ],
  [
    parseOctal('4755'),
    parseOctal('022'),
    parseOctal('755'),
  ],
];

/** Safe-directory-mode masking cases preserving sticky bits. */
export const SAFE_DIRECTORY_CASES: readonly (readonly [
mode: number,
umask: number,
expected: number,
])[] = [
  [
    parseOctal('1777'),
    parseOctal('022'),
    parseOctal('1755'),
  ],
  [
    parseOctal('755'),
    parseOctal('022'),
    parseOctal('755'),
  ],
  [
    parseOctal('2755'),
    parseOctal('027'),
    parseOctal('750'),
  ],
];
