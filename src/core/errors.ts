import type { DeepReadonly } from './readonly.js';
import { isTruthy } from './truthy.js';
import { NO_VALUE } from './absent.js';
export type FsErrorCode =
  | 'empty'
  | 'invalid'
  | 'unsupported'
  | 'not-found'
  | 'not-directory'
  | 'not-file'
  | 'not-empty'
  | 'outside'
  | 'access'
  | 'exists'
  | 'cross-device'
  | 'archive'
  | 'checksum'
  | 'interrupted'
  | 'busy'
  | 'io';

/** A domain failure that the model should see and can recover from. Permission denials and unexpected programming errors are deliberately not converted to this type; they must propagate as tool errors. */
export class FsError extends Error {
  public readonly code: FsErrorCode;

  /** @param message - @param code - */
  public constructor(message: string, code: FsErrorCode) {
    super(message);
    this.name = 'FsError';
    this.code = code;
  }
}

/** Returns the Node errno code carried by an error. @param error - @returns */
export const errnoCode = function errnoCode(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('code' in error)) {
    return NO_VALUE;
  }
  return typeof error.code === 'string' ? error.code : NO_VALUE;
};

/** Returns a printable message for an unknown thrown value. @param error - @returns */
const errorInstanceMessage = function errorInstanceMessage(error: DeepReadonly<Error>): string {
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

/** Reports whether an error represents a missing path. @param error - @returns */
export const isMissing = (error: unknown): boolean => {
  const code: string | undefined = errnoCode(error);
  return code === 'ENOENT' || code === 'ENOTDIR';
};

/** Stable FsError code for each Node errno the plugin translates. */
const ERRNO_CODES: ReadonlyMap<string, FsErrorCode> = new Map<string, FsErrorCode>([
  ['ENOENT', 'not-found'],
  ['ENOTDIR', 'not-found'],
  ['ESRCH', 'not-found'],
  ['EACCES', 'access'],
  ['EPERM', 'access'],
  ['EEXIST', 'exists'],
  ['ENOTEMPTY', 'not-empty'],
  ['EXDEV', 'cross-device'],
  ['EISDIR', 'not-file'],
]);

/** Converts a Node error into a stable FsError code. @param error - @param fallback - @returns */
export const fromErrno = function fromErrno(error: unknown, fallback: FsErrorCode = 'io'): FsError {
  const code: string | undefined = errnoCode(error);
  const message: string = errorMessage(error);
  const mapped: FsErrorCode | undefined = typeof code === 'undefined' ? NO_VALUE : ERRNO_CODES.get(code);
  return new FsError(message, mapped ?? fallback);
};
