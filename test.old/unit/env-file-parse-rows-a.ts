import {
  envMap,
  envText,
  parseBad,
  parseOk,
  type TestRow,
} from './env-file-support.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { withProperty } from '../values.js';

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
    envText('A=one;B=two;C=three'),
  ),
  parseOk(
    'accepts an export prefix as plain text',
    ['export A=one\nexport   B=two\nexported=three\n', envText('exported=three;A=one;B=two')],
  ),
  parseBad(
    'rejects export without a key and value',
    ['export', /test\.env: line 1: expected KEY=VALUE after export\./u],
    ['export # comment', /expected KEY=VALUE after export/u],
  ),
  okRow(
    'trims whitespace around the key and unquoted value',
    '  A  =   one  \nB\t=\ttwo\t\n',
    { ...withProperty('A', 'one'), ...withProperty('B', 'two') },
  ),
  parseOk(
    'accepts empty values in every form',
    [
      'A=\nB=\'\'\nC=""\nD= # comment\n',
      envMap(
        ['A', ''],
        ['B', ''],
        ['C', ''],
        ['D', ''],
      ),
    ],
  ),
  okRow(
    'keeps a literal hash without preceding whitespace and cuts a comment after it',
    'A=one # comment\nB=two#literal\nC=#comment\nD= x y \n',
    envText('A=one;B=two#literal;C=;D=x y'),
  ),
  okRow(
    'treats single-quoted values literally and allows a trailing comment',
    "A='one # two $HOME \\n'\nB='x' # comment\n",
    envMap(['A', 'one # two $HOME \\n'], ['B', 'x']),
  ),
];
