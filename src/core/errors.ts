/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

export type FsErrorCode =
  | "empty"
  | "invalid"
  | "unsupported"
  | "not-found"
  | "not-directory"
  | "not-file"
  | "not-empty"
  | "outside"
  | "access"
  | "exists"
  | "cross-device"
  | "archive"
  | "checksum"
  | "interrupted"
  | "busy"
  | "io";

/**
 * A domain failure that the model should see and can recover from. Permission
 * denials and unexpected programming errors are deliberately not converted to
 * this type; they must propagate as tool errors.
 */
export class FsError extends Error {
  readonly code: FsErrorCode;

  /**
   *
   * @param {string} message
   * @param {FsErrorCode} code
   */
  constructor(message: string, code: FsErrorCode) {
    super(message);
    this.name = "FsError";
    this.code = code;
  }
}

/**
 * Returns the Node errno code carried by an error.
 *
 * @param {unknown} error
 * @returns {string | undefined}
 */
export function errnoCode(error: unknown): string | undefined {
  if (typeof error !== "object" || error === null) return undefined;
  const code: string | undefined = (error as NodeJS.ErrnoException).code;
  return typeof code === "string" ? code : undefined;
}

/**
 * Returns a printable message for an unknown thrown value.
 *
 * @param {unknown} error
 * @returns {string}
 */
export function errorMessage(error: unknown): string {
  if (error instanceof Error && error.message) return error.message;
  return String(error);
}

/**
 * Reports whether an error represents a missing path.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export function isMissing(error: unknown): boolean {
  const code: string | undefined = errnoCode(error);
  return code === "ENOENT" || code === "ENOTDIR";
}

/**
 * Reports whether an error represents a permission denial.
 *
 * @param {unknown} error
 * @returns {boolean}
 */
export function isPermission(error: unknown): boolean {
  const code: string | undefined = errnoCode(error);
  return code === "EACCES" || code === "EPERM";
}

/**
 * Converts a Node error into a stable FsError code.
 *
 * @param {unknown} error
 * @param {FsErrorCode} [fallback]
 * @returns {FsError}
 */
export function fromErrno(error: unknown, fallback: FsErrorCode = "io"): FsError {
  const code: string | undefined = errnoCode(error);
  const message: string = errorMessage(error);
  if (code === "ENOENT" || code === "ENOTDIR" || code === "ESRCH") {
    return new FsError(message, "not-found");
  }
  if (code === "EACCES" || code === "EPERM") {
    return new FsError(message, "access");
  }
  if (code === "EEXIST") {
    return new FsError(message, "exists");
  }
  if (code === "ENOTEMPTY") {
    return new FsError(message, "not-empty");
  }
  if (code === "EXDEV") {
    return new FsError(message, "cross-device");
  }
  if (code === "EISDIR") {
    return new FsError(message, "not-file");
  }
  return new FsError(message, fallback);
}
