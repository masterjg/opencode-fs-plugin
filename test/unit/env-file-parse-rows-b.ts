import {
  expectInvalidNames,
  expectParser,
  type TestRow,
} from './env-file-support.js';
import { namedKey23 } from '../named-keys.js';

export const PARSE_ROWS_B: readonly TestRow[] = [
  [
    'decodes only the documented double-quote escapes and expands nothing',
    (): void => expectParser({
      maps: [
        [
          `${String.raw `A="line\nnext\t\rcr\"q\"\\$HOME # literal"`}\n`,
          { [namedKey23]: 'line\nnext\t\rcr"q"\\$HOME # literal' },
        ],
      ],
    }),
  ],
  [
    'keeps equals signs inside a value',
    (): void => expectParser({ maps: [['A=a=b=c\n', { [namedKey23]: 'a=b=c' }]] }),
  ],
  [
    'lets a later duplicate key win',
    (): void => expectParser({ maps: [['A=first\nA=second\n', { [namedKey23]: 'second' }]] }),
  ],
  [
    'rejects a line without equals',
    (): void => expectParser({ errors: [['A=one\nBROKEN\n', /test\.env: line 2: expected KEY=VALUE\./u]] }),
  ],
  [
    'rejects invalid names without echoing the line',
    (): void => expectInvalidNames([
      '=x',
      '1BAD=x',
      'BAD-NAME=x',
      'A.B=x',
      'BAD NAME=x',
    ]),
  ],
  [
    'rejects unterminated and malformed quoted values',
    (): void => expectParser({
      errors: [
        ["A='x", /unterminated single-quoted value/u],
        ['A="x', /unterminated double-quoted value/u],
        ["A='x' y", /unexpected characters after a quoted value/u],
        ['A="x" y', /unexpected characters after a quoted value/u],
      ],
    }),
  ],
  [
    'rejects unsupported escapes without echoing them',
    (): void => expectParser({
      errors: [
        [
          'A="\\q7secret"',
          /unsupported escape sequence/u,
          'q7secret',
        ],
        ['A="x\\', /unsupported escape sequence/u],
      ],
    }),
  ],
  [
    'rejects NUL bytes without echoing the value',
    (): void => expectParser({ errors: [[
      'A=s3cret\0rest',
      /line 1: A must not contain NUL bytes\./u,
      's3cret',
    ]] }),
  ],
  [
    'refuses PATH and TMPDIR through the shared environment validator',
    (): void => expectParser({
      errors: [
        ['PATH=/tmp/bin\n', /cannot set PATH/u],
        ['TMPDIR=/tmp\n', /cannot set TMPDIR/u],
      ],
    }),
  ],
];
