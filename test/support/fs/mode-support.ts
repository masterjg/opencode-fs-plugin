import { NumberRadices } from '@/core/support/number-radices.js';
import { FileModeCodec as PosixFileModeCodec } from '@/core/fs/mode/posix/file-mode-codec.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TestRuntime } from '@support/test-runtime.js';
import { withTestRuntime } from '@support/with-test-runtime.js';

const parseOctal = function parseOctal(text: string): number {
  return Number.parseInt(text, NumberRadices.octal);
};

type ParseCase = readonly [
mode: string,
base: number,
isDirectory: boolean,
expected: number,
];
type UmaskParseCase = readonly [
mode: string,
base: number,
isDirectory: boolean,
umask: number,
expected: number,
];
type FormatCase = readonly [mode: number, expected: string];
type InvalidCase = readonly [mode: string, throws: boolean];

const MODE_644 = parseOctal('644');
const MODE_666 = parseOctal('666');
const MODE_755 = parseOctal('755');
const MODE_777 = parseOctal('777');
const MODE_1777 = parseOctal('1777');
const MODE_2755 = parseOctal('2755');

const withModeCodec = async function withModeCodec(
  run: (codec: Ro<PosixFileModeCodec>, runtime: Ro<TestRuntime>) => void,
): Promise<void> {
  await withTestRuntime((runtime): void => {
    run(new PosixFileModeCodec(runtime), runtime);
  });
};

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

const PARSE_CASES: readonly ParseCase[] = PARSE_TABLE.map(parseRow);
const UMASK_PARSE_CASES: readonly UmaskParseCase[] = [
  [
    '+x',
    MODE_644,
    false,
    parseOctal('022'),
    MODE_755,
  ],
  [
    '+x',
    MODE_644,
    false,
    parseOctal('077'),
    parseOctal('744'),
  ],
  [
    'a-w',
    MODE_666,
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

const FORMAT_CASES: readonly FormatCase[] = FORMAT_TABLE.map(
  ([mode, expected]: readonly [string, string]): FormatCase => [parseOctal(mode), expected],
);

const INVALID_CASES: readonly InvalidCase[] = [
  ['', true],
  ['u+q', true],
  ['u', true],
  ['u+', false],
  ['u=rwx,', true],
  ['9999', true],
];

const SAFE_MODE_CASES: readonly (readonly [
mode: number,
umask: number,
expected: number,
])[] = [
  [
    MODE_666,
    parseOctal('022'),
    MODE_644,
  ],
  [
    MODE_777,
    parseOctal('077'),
    parseOctal('700'),
  ],
  [
    parseOctal('4755'),
    parseOctal('022'),
    MODE_755,
  ],
];

const SAFE_DIRECTORY_CASES: readonly (readonly [
mode: number,
umask: number,
expected: number,
])[] = [
  [
    MODE_1777,
    parseOctal('022'),
    parseOctal('1755'),
  ],
  [
    MODE_755,
    parseOctal('022'),
    MODE_755,
  ],
  [
    MODE_2755,
    parseOctal('027'),
    parseOctal('750'),
  ],
];

/** Shared file mode parser, formatter, and codec fixtures. */
export const modeSupport = {
  formatCases: FORMAT_CASES,
  invalidCases: INVALID_CASES,
  mode644: MODE_644,
  mode666: MODE_666,
  mode755: MODE_755,
  mode777: MODE_777,
  mode1777: MODE_1777,
  mode2755: MODE_2755,
  parseCases: PARSE_CASES,
  safeDirectoryCases: SAFE_DIRECTORY_CASES,
  safeModeCases: SAFE_MODE_CASES,
  umaskParseCases: UMASK_PARSE_CASES,
  withModeCodec,
};
