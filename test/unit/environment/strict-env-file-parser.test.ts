import { expect, it } from 'vitest';
import { ShellEnvNameValidator } from '@/core/environment/env-vars/shell-env-name-validator.js';
import { StrictEnvFileParser } from '@/core/environment/env-file/strict-env-file-parser.js';
import { ValidatedCommandEnvVarsResolver } from '@/core/environment/env-vars/validated-command-env-vars-resolver.js';

const validator = new ShellEnvNameValidator();

const parser = new StrictEnvFileParser({
  commandEnvVars: new ValidatedCommandEnvVarsResolver(validator),
  nameValidator: validator,
});

it('parses empty files, comments, CRLF, duplicates, and trimming', (): void => {
  expect(parser.parse('', 'test.env')).toEqual({});
  expect(parser.parse('\n   \n\t\n# comment\n   # indented\n', 'test.env')).toEqual({});
  expect(parser.parse(
    'alpha=one\r\nbeta=two\ngamma= a=b=c \nalpha=last\ndelta=\n',
    'test.env',
  )).toEqual({
    alpha: 'last',
    beta: 'two',
    delta: '',
    gamma: 'a=b=c',
  });
});

it('handles export prefixes and unquoted comments', (): void => {
  expect(parser.parse(
    'export alpha=one\nexport   beta=two\nexported=three\n',
    'test.env',
  )).toEqual({
    alpha: 'one',
    beta: 'two',
    exported: 'three',
  });
  expect(parser.parse(
    'alpha=one # comment\nbeta=two#literal\ngamma=#comment\ndelta= x y \n',
    'test.env',
  )).toEqual({
    alpha: 'one',
    beta: 'two#literal',
    delta: 'x y',
    gamma: '',
  });
  expect((): Readonly<Record<string, string>> => parser.parse('export', 'test.env')).toThrow(
    /test\.env: line 1: expected KEY=VALUE after export\./u,
  );
  expect((): Readonly<Record<string, string>> => parser.parse('export # comment', 'test.env'))
    .toThrow(/expected KEY=VALUE after export\./u);
});

it('parses quoted values and documented escapes', (): void => {
  expect(parser.parse(
    "alpha='one # two $HOME \\n'\nbeta='x' # comment\ngamma=''\n",
    'test.env',
  )).toEqual({
    alpha: 'one # two $HOME \\n',
    beta: 'x',
    gamma: '',
  });
  const quoted: string = `${String.raw `alpha="line\nnext\t\rcr\"q\"\\$HOME # literal"`}\n`;
  expect(parser.parse(quoted, 'test.env')).toEqual({
    alpha: 'line\nnext\t\rcr"q"\\$HOME # literal',
  });
  const commented: string = `${String.raw `alpha="x" # comment`}\n`;
  expect(parser.parse(commented, 'test.env')).toEqual({ alpha: 'x' });
});

it('rejects malformed quoting, escapes, and assignments', (): void => {
  expect((): Readonly<Record<string, string>> => parser.parse("alpha='x", 'test.env')).toThrow(
    /line 1: unterminated single-quoted value\./u,
  );
  expect((): Readonly<Record<string, string>> => parser.parse('alpha="x', 'test.env')).toThrow(
    /line 1: unterminated double-quoted value\./u,
  );
  expect((): Readonly<Record<string, string>> => parser.parse("alpha='x' y\n", 'test.env')).toThrow(
    /unexpected characters after a quoted value/u,
  );
  expect((): Readonly<Record<string, string>> => parser.parse('alpha="x" y\n', 'test.env')).toThrow(
    /unexpected characters after a quoted value/u,
  );
  expect(
    (): Readonly<Record<string, string>> => parser.parse(`${String.raw `alpha="\qsecret"`}\n`, 'test.env'),
  ).toThrow(/unsupported escape sequence/u);
  expect((): Readonly<Record<string, string>> => parser.parse('alpha=one\nBROKEN\n', 'test.env'))
    .toThrow(/test\.env: line 2: expected KEY=VALUE\./u);
});

it('rejects invalid names, NUL values, and managed keys', (): void => {
  for (const line of [
    '=x',
    '1BAD=x',
    'BAD-NAME=x',
    'alpha.B=x',
    'BAD NAME=x',
  ]) {
    expect((): Readonly<Record<string, string>> => parser.parse(`${line}\n`, 'test.env')).toThrow(
      /line 1: invalid environment variable name\./u,
    );
  }
  expect((): Readonly<Record<string, string>> => parser.parse('alpha=s3cret\0rest\n', 'test.env'))
    .toThrow(/^test\.env: line 1: alpha must not contain NUL bytes\.$/u);
  expect((): Readonly<Record<string, string>> => parser.parse('PATH=/tmp/bin\n', 'test.env')).toThrow(
    /cannot set PATH/u,
  );
  expect((): Readonly<Record<string, string>> => parser.parse('TMPDIR=/tmp\n', 'test.env')).toThrow(
    /cannot set TMPDIR/u,
  );
});
