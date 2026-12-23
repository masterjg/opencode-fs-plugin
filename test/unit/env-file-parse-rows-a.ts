import {
  expectParser,
  type TestRow,
} from './env-file-support.js';
import {
  namedKey23,
  namedKey26,
  namedKey27,
  namedKey32,
} from '../named-keys.js';

export const PARSE_ROWS_A: readonly TestRow[] = [
  [
    'accepts an empty file, blank lines, and comments',
    (): void => expectParser({
      maps: [
        ['', {}],
        ['\n   \n\t\n# comment\n   # indented\n', {}],
      ],
    }),
  ],
  [
    'accepts LF and CRLF line endings',
    (): void => expectParser({
      maps: [
        [
          'A=one\r\nB=two\r\nC=three\n',
          {
            [namedKey23]: 'one',
            [namedKey26]: 'two',
            [namedKey27]: 'three',
          },
        ],
      ],
    }),
  ],
  [
    'accepts an export prefix as plain text',
    (): void => expectParser({
      maps: [
        [
          'export A=one\nexport   B=two\nexported=three\n',
          {
            exported: 'three',
            [namedKey23]: 'one',
            [namedKey26]: 'two',
          },
        ],
      ],
    }),
  ],
  [
    'rejects export without a key and value',
    (): void => expectParser({
      errors: [
        ['export', /test\.env: line 1: expected KEY=VALUE after export\./u],
        ['export # comment', /expected KEY=VALUE after export/u],
      ],
    }),
  ],
  [
    'trims whitespace around the key and unquoted value',
    (): void => expectParser({
      maps: [
        [
          '  A  =   one  \nB\t=\ttwo\t\n',
          {
            [namedKey23]: 'one',
            [namedKey26]: 'two',
          },
        ],
      ],
    }),
  ],
  [
    'accepts empty values in every form',
    (): void => expectParser({
      maps: [
        [
          'A=\nB=\'\'\nC=""\nD= # comment\n',
          {
            [namedKey23]: '',
            [namedKey26]: '',
            [namedKey27]: '',
            [namedKey32]: '',
          },
        ],
      ],
    }),
  ],
  [
    'keeps a literal hash without preceding whitespace and cuts a comment after it',
    (): void => expectParser({
      maps: [
        [
          'A=one # comment\nB=two#literal\nC=#comment\nD= x y \n',
          {
            [namedKey23]: 'one',
            [namedKey26]: 'two#literal',
            [namedKey27]: '',
            [namedKey32]: 'x y',
          },
        ],
      ],
    }),
  ],
  [
    'treats single-quoted values literally and allows a trailing comment',
    (): void => expectParser({
      maps: [
        ["A='one # two $HOME \\n'\nB='x' # comment\n", { [namedKey23]: 'one # two $HOME \\n', [namedKey26]: 'x' }],
      ],
    }),
  ],
];
