import {
  magic0o010644,
  magic0o020644,
  magic0o060644,
  magic0o100644,
  magic0o101776,
  magic0o101777,
  magic0o104644,
  magic0o104755,
  magic0o120777,
  magic0o140644,
  magic0o1755,
  magic0o2755,
  magic0o40755,
  magic0o600,
  magic0o644,
  magic0o6755,
  magic0o744,
  magic0o755,
  magic0o7755,
  magic0o777,
} from '../magic-numbers.js';

export type ParseRow = readonly [
  input: string,
  base: number,
  execute: boolean,
  expected: number,
];
export type ParseGroup = readonly [name: string, rows: readonly ParseRow[]];

export const PARSE: readonly ParseGroup[] = [
  [
    'parses octal modes',
    [
      [
        '755',
        magic0o777,
        false,
        magic0o755,
      ],
      [
        '2755',
        magic0o777,
        false,
        magic0o2755,
      ],
    ],
  ],
  [
    'parses symbolic additions and removals',
    [
      [
        'u+x,g-w,o=r',
        magic0o644,
        false,
        magic0o744,
      ],
      [
        'a+x',
        magic0o644,
        false,
        magic0o755,
      ],
      [
        'u=rwx,go=rx',
        magic0o600,
        false,
        magic0o755,
      ],
    ],
  ],
  [
    'handles conditional execute',
    [
      [
        'a+X',
        magic0o644,
        true,
        magic0o755,
      ],
      [
        'a+X',
        magic0o644,
        false,
        magic0o644,
      ],
    ],
  ],
  [
    'handles setuid and setgid',
    [
      [
        'u+s,g+s,+t',
        magic0o755,
        false,
        magic0o7755,
      ],
      [
        'o+s',
        magic0o755,
        false,
        magic0o755,
      ],
    ],
  ],
  [
    'handles sticky bits',
    [
      [
        'a+t',
        magic0o755,
        false,
        magic0o1755,
      ],
      [
        'o+t',
        magic0o755,
        false,
        magic0o1755,
      ],
    ],
  ],
  [
    'ignores non-applicable bits',
    [
      [
        'u+t',
        magic0o755,
        false,
        magic0o755,
      ],
      [
        '+s',
        magic0o755,
        false,
        magic0o6755,
      ],
    ],
  ],
];

export const FORMAT_CODES: readonly number[] = [
  magic0o100644,
  magic0o40755,
  magic0o120777,
  magic0o010644,
  magic0o140644,
  magic0o060644,
  magic0o020644,
  magic0o104755,
  magic0o104644,
  magic0o101777,
  magic0o101776,
];

export const FORMAT_TEXT: readonly string[] = [
  '-rw-r--r--',
  'drwxr-xr-x',
  'lrwxrwxrwx',
  'prw-r--r--',
  'srw-r--r--',
  'brw-r--r--',
  'crw-r--r--',
  '-rwsr-xr-x',
  '-rwSr--r--',
  '-rwxrwxrwt',
  '-rwxrwxrwT',
];

export const INVALID: readonly (readonly [string, boolean])[] = [
  ['', true],
  ['u+q', true],
  ['u', true],
  ['u+', false],
  ['u=rwx,', true],
  ['9999', true],
];
