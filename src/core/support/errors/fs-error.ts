import type { CodedError } from './coded-error.js';
import type { FsErrorCode } from './fs-error-code.js';

/** Filesystem or tool failure carrying a stable machine-readable code. */
export class FsError extends Error implements CodedError {
  public readonly code: FsErrorCode;

  public constructor(message: string, code: FsErrorCode) {
    super(message);
    this.name = 'FsError';
    this.code = code;
  }
}
