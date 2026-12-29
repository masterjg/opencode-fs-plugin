import { expect, it } from 'vitest';
import { Digits } from '@/core/support/numbers/digits.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import { ShellEnvNameValidator } from '@/core/environment/env-vars/shell-env-name-validator.js';
import { ValidatedCommandEnvVarsResolver } from '@/core/environment/env-vars/validated-command-env-vars-resolver.js';

const validator = new ShellEnvNameValidator();
const resolver = new ValidatedCommandEnvVarsResolver(validator);

it('validates shell environment names', (): void => {
  expect(validator.isValid('alphaOne')).toBe(true);
  expect(validator.isValid('_alphaOne')).toBe(true);
  expect(validator.isValid('1alphaOne')).toBe(false);
  expect(validator.isValid('alpha-Beta')).toBe(false);
});

it('resolves valid maps and defaults when unset', (): void => {
  expect(resolver.resolve(NO_VALUE)).toEqual({});
  expect(resolver.resolve({
    alpha: 'one',
    beta: 'two',
  })).toEqual({
    alpha: 'one',
    beta: 'two',
  });
  expect(resolver.resolve({ alpha: 'x' }, 'envVars')).toEqual({ alpha: 'x' });
});

it('rejects non-object environment maps', (): void => {
  expect((): Readonly<Record<string, string>> => resolver.resolve('x')).toThrow(/must be an object/u);
  expect((): Readonly<Record<string, string>> => resolver.resolve(null)).toThrow(/must be an object/u);
  expect((): Readonly<Record<string, string>> => resolver.resolve([])).toThrow(/must be an object/u);
});

it('rejects invalid names, managed keys, and non-string or NUL values', (): void => {
  const invalidName: unknown = Object.fromEntries([['BAD-NAME', 'x']]);
  const managedPath: unknown = Object.fromEntries([['PATH', '/bin']]);
  const managedTmp: unknown = Object.fromEntries([['TMPDIR', '/tmp']]);
  const nulValue: unknown = { alpha: 'x\0y' };
  expect((): Readonly<Record<string, string>> => resolver.resolve(invalidName)).toThrow(
    /invalid environment variable name/u,
  );
  expect((): Readonly<Record<string, string>> => resolver.resolve(managedPath)).toThrow(
    /cannot set PATH/u,
  );
  expect((): Readonly<Record<string, string>> => resolver.resolve(managedTmp)).toThrow(
    /cannot set TMPDIR/u,
  );
  expect((): Readonly<Record<string, string>> => resolver.resolve({ alpha: Digits.one })).toThrow(
    /\.alpha must be a string/u,
  );
  expect((): Readonly<Record<string, string>> => resolver.resolve(nulValue)).toThrow(
    /must not contain NUL bytes/u,
  );
});
