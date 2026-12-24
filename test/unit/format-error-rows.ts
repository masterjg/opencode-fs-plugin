import {
  errnoCode,
  errorMessage,
  fromErrno,
  isMissing,
} from '../../src/core/errors.js';
import { row, type Row } from './format-row-types.js';
import { expect } from 'vitest';
import { isTruthy } from '../../src/core/truthy.js';
import { mv } from '../magic-numbers.js';
import { NO_VALUE } from '../../src/core/absent.js';

const ERRNO_CODES: readonly string[] = (
  'ENOENT:not-found ENOTDIR:not-found EACCES:access EPERM:access EEXIST:exists '
  + 'ENOTEMPTY:not-empty EXDEV:cross-device EISDIR:not-file EIO:io'
).split(' ');

const errnoRows = function errnoRows(): void {
  const errno: Error & { code: string } = Object.assign(new Error('nope'), { code: 'ENOENT' });
  expect([
    errnoCode(errno),
    errnoCode(null),
    errnoCode({}),
  ]).toEqual([
    'ENOENT',
    NO_VALUE,
    NO_VALUE,
  ]);
  expect([
    errorMessage(errno),
    errorMessage('x'),
    errorMessage(new Error('')),
    isMissing(errno),
  ]).toEqual([
    'nope',
    'x',
    'Error',
    true,
  ]);
};

const oddErrnoRows = function oddErrnoRows(): void {
  const numericCode: Error & { code: number } = Object.assign(new Error('code'), { code: mv('magic1') });
  expect(errnoCode(numericCode)).toBe(NO_VALUE);
  expect([
    errorMessage(Error),
    errorMessage(Symbol(NO_VALUE)),
    errorMessage(Symbol('sym')),
  ]).toEqual([
    'Error',
    'Symbol',
    'sym',
  ]);
  const expected: readonly string[] = [
    '1',
    'true',
    '1',
    'undefined',
  ];
  expect([
    errorMessage(mv('magic1')),
    errorMessage(true),
    errorMessage(BigInt(mv('magic1'))),
    errorMessage(NO_VALUE),
  ]).toEqual(expected);
  expect([errorMessage(null), errorMessage({})]).toEqual(['null', '[object Object]']);
};

const truthyRows = function truthyRows(): void {
  expect([
    isTruthy(NO_VALUE),
    isTruthy(null),
    isTruthy(true),
    isTruthy(false),
  ]).toEqual([
    false,
    false,
    true,
    false,
  ]);
  expect([
    isTruthy(''),
    isTruthy('x'),
    isTruthy(mv('magic0')),
    isTruthy(mv('magic1')),
    isTruthy(Number.NaN),
    isTruthy({}),
  ]).toEqual([
    false,
    true,
    false,
    true,
    false,
    true,
  ]);
  expect([isTruthy(BigInt(mv('magic0'))), isTruthy(BigInt(mv('magic1')))]).toEqual([false, true]);
};

const failureRows = function failureRows(): void {
  for (const entry of ERRNO_CODES) {
    const [errno, code] = entry.split(':');
    expect(fromErrno(Object.assign(new Error(errno), { code: errno })).code).toBe(code);
  }
};

const errorRows: Row[] = [];
errorRows.push(row('reads errno codes and messages', errnoRows));
errorRows.push(['formats non-Error values and odd errno codes', oddErrnoRows]);
errorRows.push(row('evaluates truthiness for primitives and objects', truthyRows));
errorRows.push(['maps errno failures', failureRows]);

export const ERROR_ROWS: Row[] = errorRows;
