import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { FsErrorMapper } from '@/core/execution/fs-error-mapper.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Maps curl failures using timeout and abort state from the request guard.
 */
export class AbortErrorMapper implements FsErrorMapper {
  private readonly controller: Ro<AbortController>;

  private readonly isTimedOut: () => boolean;

  private readonly messages: Ro<ErrorNormalizer>;

  private readonly timeoutMs: number;

  /**
   * Creates the abort error mapper instance.
   *
   * @param controller The controller input.
   * @param isTimedOut The is timed out input.
   * @param timeoutMs The timeout ms input.
   * @param messages The messages input.
   */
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

  /**
   * Maps the configured value.
   *
   * @param error The error input.
   * @returns The resulting value.
   */
  public map(error: unknown): FsError {
    if (FsError.is(error)) {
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
