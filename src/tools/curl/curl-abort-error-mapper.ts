import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { FsErrorMapper } from '../../core/execution/fs-error-mapper.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Maps curl failures using timeout and abort state from the request guard. */
export class CurlAbortErrorMapper implements FsErrorMapper {
  private readonly controller: Ro<AbortController>;

  private readonly isTimedOut: () => boolean;

  private readonly messages: Ro<ErrorNormalizer>;

  private readonly timeoutMs: number;

  public constructor(
    controller: Ro<AbortController>,
    isTimedOut: () => boolean,
    timeoutMs: number,
    messages: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer(),
  ) {
    this.controller = controller;
    this.isTimedOut = isTimedOut;
    this.timeoutMs = timeoutMs;
    this.messages = messages;
  }

  public map(error: unknown): FsError {
    if (error instanceof FsError) {
      return error;
    }
    if (this.controller.signal.aborted) {
      const message: string = this.isTimedOut()
        ? `HTTP request timed out after ${String(this.timeoutMs)} ms.`
        : 'HTTP request aborted.';
      return new FsError(message, 'interrupted');
    }
    return new FsError(`HTTP request failed: ${this.messages.message(error)}`, 'io');
  }
}
