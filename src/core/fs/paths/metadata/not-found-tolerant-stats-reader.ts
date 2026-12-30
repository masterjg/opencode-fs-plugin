import { FsError } from '@/core/errors/fs-error.js';
import type { FsErrorCode } from '@/core/errors/fs-error-code.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Sandbox } from '@/core/sandbox/lifecycle/sandbox.js';
import type { Stats } from 'node:fs';

const MISSING_CODE: FsErrorCode = 'not-found';

/**
 * Reads optional sandbox metadata while propagating unexpected failures.
 */
export class NotFoundTolerantStatsReader {
  private readonly missingCode: FsErrorCode = MISSING_CODE;

  /**
   * Reads the configured value.
   *
   * @param sandbox The sandbox input.
   * @param full The full input.
   * @param requested The requested input.
   * @returns The resulting value.
   */
  public async read(
    sandbox: Ro<Sandbox>,
    full: string,
    requested: string,
  ): Promise<Stats | undefined> {
    try {
      return await sandbox.lstat(full, requested);
    } catch (error: unknown) {
      if (!FsError.is(error) || error.code !== this.missingCode) {
        throw error;
      }
      return NO_VALUE;
    }
  }
}
