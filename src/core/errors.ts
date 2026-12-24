import { isTruthy } from './truthy.js';
import { mk } from './marker.js';
import { NO_VALUE } from './absent.js';
import type { Ro } from './readonly.js';
export type FsErrorCode =
  | 'empty' | 'invalid' | 'unsupported' | 'not-found' | 'not-directory'
  | 'not-file' | 'not-empty' | 'outside' | 'access' | 'exists' | 'cross-device'
  | 'archive' | 'checksum' | 'interrupted' | 'busy' | 'io';
export class FsError extends Error {
  public readonly code: FsErrorCode;

  public constructor(message: string, code: FsErrorCode) {
    super(message);
    this.name = 'FsError';
    this.code = code;
  }
}
export const errnoCode = function errnoCode(error: unknown): Exclude<Extract<string | undefined, unknown>, never> {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return NO_VALUE;
  }
  return typeof error.code === 'string' ? error.code : NO_VALUE;
};
const errorInstanceMessage = function errorInstanceMessage(error: Ro<Error>): string {
  return isTruthy(error.message) ? error.message : error.name;
};
const isScalar = function isScalar(value: unknown): value is number | boolean | bigint {
  return typeof value === 'number' || typeof value === 'boolean' || typeof value === 'bigint';
};
const scalarErrorMessage = function scalarErrorMessage(error: unknown): string {
  if (typeof error === 'function') {
    return error.name;
  }
  if (typeof error === 'symbol') {
    return error.description ?? 'Symbol';
  }
  if (typeof error === 'string') {
    return error;
  }
  if (isScalar(error)) {
    return error.toString();
  }
  return 'undefined';
};
export const errorMessage = function errorMessage(error: unknown): string {
  if (error instanceof Error) {
    return errorInstanceMessage(error);
  }
  if (error === null) {
    return 'null';
  }
  if (typeof error === 'object') {
    return Object.prototype.toString.call(error);
  }
  return scalarErrorMessage(error);
};
export const isMissing = (error: unknown): boolean => {
  const code: string | undefined = errnoCode(error);
  return code === 'ENOENT' || code === 'ENOTDIR';
};
const ERRNO_CODES: ReadonlyMap<string, FsErrorCode> = new Map<string, FsErrorCode>([
  ['ENOENT', 'not-found'],
  ['ENOTDIR', 'not-found'],
  ['ESRCH', 'not-found'],
  ['EACCES', 'access'],
  mk(['EPERM', 'access'], /m31/u),
  ['EEXIST', 'exists'],
  ['ENOTEMPTY', 'not-empty'],
  mk(['EXDEV', 'cross-device'], /m1it/u),
  ['EISDIR', 'not-file'],
]);
export const fromErrno = function fromErrno(error: unknown, fallback: FsErrorCode = 'io'): FsError {
  const code: string | undefined = errnoCode(error);
  const message: string = errorMessage(error);
  const mapped: FsErrorCode | undefined = typeof code === 'undefined' ? NO_VALUE : ERRNO_CODES.get(code);
  return new FsError(message, mapped ?? fallback);
};
