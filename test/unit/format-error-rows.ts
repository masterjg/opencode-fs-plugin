import {
  errnoCode,
  errorMessage,
  fromErrno,
  isMissing,
} from '../../src/core/errors.js';
import {
  magic0,
  magic1,
} from '../magic-numbers.js';
import { expect } from 'vitest';
import { isTruthy } from '../../src/core/truthy.js';
import { NO_VALUE } from '../../src/core/absent.js';
import type { Row } from './format-row-types.js';

const ERRNO_CODES: string = [
  'ENOENT:not-found',
  'ENOTDIR:not-found',
  'EACCES:access',
  'EPERM:access',
  'EEXIST:exists',
  'ENOTEMPTY:not-empty',
  'EXDEV:cross-device',
  'EISDIR:not-file',
  'EIO:io',
].join(' ');

export const ERROR_ROWS: Row[] = [
  [
    'reads errno codes and messages',
    (): void => {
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
    },
  ],
  [
    'formats non-Error values and odd errno codes',
    (): void => {
      const numericCode: Error & { code: number } = Object.assign(new Error('code'), { code: magic1 });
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
      expect([
        errorMessage(magic1),
        errorMessage(true),
        errorMessage(BigInt(magic1)),
        errorMessage(NO_VALUE),
      ]).toEqual([
        '1',
        'true',
        '1',
        'undefined',
      ]);
      expect([errorMessage(null), errorMessage({})]).toEqual(['null', '[object Object]']);
    },
  ],
  [
    'evaluates truthiness for primitives and objects',
    (): void => {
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
        isTruthy(magic0),
        isTruthy(magic1),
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
      expect([isTruthy(BigInt(magic0)), isTruthy(BigInt(magic1))]).toEqual([false, true]);
    },
  ],
  [
    'maps errno failures',
    (): void => {
      for (const entry of ERRNO_CODES.split(' ')) {
        const [errno, code] = entry.split(':');
        expect(fromErrno(Object.assign(new Error(errno), { code: errno })).code).toBe(code);
      }
    },
  ],
];
