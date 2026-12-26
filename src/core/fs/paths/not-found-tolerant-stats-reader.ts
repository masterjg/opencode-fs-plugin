import { FsError } from '../../support/errors/fs-error.js';
import type { FsErrorCode } from '../../support/errors/fs-error-code.js';
import { NO_VALUE } from '../../support/absent/no-value.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { Sandbox } from '../../sandbox/sandbox.js';
import type { SandboxOptionalStatsReader } from './sandbox-optional-stats-reader.js';
import type { Stats } from 'node:fs';

const MISSING_CODE: FsErrorCode = 'not-found';

/** Reads optional sandbox metadata while propagating unexpected failures. */
export class NotFoundTolerantStatsReader implements SandboxOptionalStatsReader {
  private readonly missingCode: FsErrorCode = MISSING_CODE;

  public async read(
    sandbox: Ro<Sandbox>,
    full: string,
    requested: string,
  ): Promise<Stats | undefined> {
    try {
      return await sandbox.lstat(full, requested);
    } catch (error: unknown) {
      if (!(error instanceof FsError) || error.code !== this.missingCode) {
        throw error;
      }
      return NO_VALUE;
    }
  }
}
