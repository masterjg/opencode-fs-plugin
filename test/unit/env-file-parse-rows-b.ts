import {
  envMap,
  expectInvalidNames,
  parseBad,
  parseOk,
  type TestRow,
} from './env-file-support.js';
import { namedKey23 } from '../named-keys.js';

export const PARSE_ROWS_B: readonly TestRow[] = [
  parseOk('decodes only the documented double-quote escapes and expands nothing', [
    `${String.raw `A="line\nnext\t\rcr\"q\"\\$HOME # literal"`}\n`,
    envMap([namedKey23, 'line\nnext\t\rcr"q"\\$HOME # literal']),
  ]),
  parseOk('keeps equals signs inside a value', ['A=a=b=c\n', envMap([namedKey23, 'a=b=c'])]),
  parseOk('lets a later duplicate key win', ['A=first\nA=second\n', envMap([namedKey23, 'second'])]),
  parseBad('rejects a line without equals', ['A=one\nBROKEN\n', /test\.env: line 2: expected KEY=VALUE\./u]),
  ['rejects invalid names without echoing the line', (): void => expectInvalidNames([
    '=x',
    '1BAD=x',
    'BAD-NAME=x',
    'A.B=x',
    'BAD NAME=x',
  ])],
  parseBad(
    'rejects unterminated and malformed quoted values',
    ["A='x", /unterminated single-quoted value/u],
    ['A="x', /unterminated double-quoted value/u],
    ["A='x' y", /unexpected characters after a quoted value/u],
    ['A="x" y', /unexpected characters after a quoted value/u],
  ),
  parseBad(
    'rejects unsupported escapes without echoing them',
    [
      'A="\\q7secret"',
      /unsupported escape sequence/u,
      'q7secret',
    ],
    ['A="x\\', /unsupported escape sequence/u],
  ),
  parseBad('rejects NUL bytes without echoing the value', [
    'A=s3cret\0rest',
    /line 1: A must not contain NUL bytes\./u,
    's3cret',
  ]),
  parseBad(
    'refuses PATH and TMPDIR through the shared environment validator',
    ['PATH=/tmp/bin\n', /cannot set PATH/u],
    ['TMPDIR=/tmp\n', /cannot set TMPDIR/u],
  ),
];
