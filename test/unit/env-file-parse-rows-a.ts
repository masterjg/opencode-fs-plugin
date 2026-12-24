import {
  envMap,
  envText,
  parseBad,
  parseOk,
  type TestRow,
} from './env-file-support.js';
import {
  namedKey23,
  namedKey26,
  namedKey27,
  namedKey32,
} from '../named-keys.js';
import type { DeepReadonly } from '../../src/core/readonly.js';

const okRow = (
  name: string,
  input: string,
  expected: DeepReadonly<Record<string, string>>,
): TestRow => parseOk(name, [input, expected]);

export const PARSE_ROWS_A: readonly TestRow[] = [
  parseOk(
    'accepts an empty file, blank lines, and comments',
    ['', {}],
    ['\n   \n\t\n# comment\n   # indented\n', {}],
  ),
  okRow(
    'accepts LF and CRLF line endings',
    'A=one\r\nB=two\r\nC=three\n',
    envText(`${namedKey23}=one;${namedKey26}=two;${namedKey27}=three`),
  ),
  parseOk(
    'accepts an export prefix as plain text',
    ['export A=one\nexport   B=two\nexported=three\n', envText(`exported=three;${namedKey23}=one;${namedKey26}=two`)],
  ),
  parseBad(
    'rejects export without a key and value',
    ['export', /test\.env: line 1: expected KEY=VALUE after export\./u],
    ['export # comment', /expected KEY=VALUE after export/u],
  ),
  okRow(
    'trims whitespace around the key and unquoted value',
    '  A  =   one  \nB\t=\ttwo\t\n',
    { [namedKey23]: 'one', [namedKey26]: 'two' },
  ),
  parseOk(
    'accepts empty values in every form',
    [
      'A=\nB=\'\'\nC=""\nD= # comment\n',
      envMap(
        [namedKey23, ''],
        [namedKey26, ''],
        [namedKey27, ''],
        [namedKey32, ''],
      ),
    ],
  ),
  okRow(
    'keeps a literal hash without preceding whitespace and cuts a comment after it',
    'A=one # comment\nB=two#literal\nC=#comment\nD= x y \n',
    envText(`${namedKey23}=one;${namedKey26}=two#literal;${namedKey27}=;${namedKey32}=x y`),
  ),
  okRow(
    'treats single-quoted values literally and allows a trailing comment',
    "A='one # two $HOME \\n'\nB='x' # comment\n",
    envMap([namedKey23, 'one # two $HOME \\n'], [namedKey26, 'x']),
  ),
];
