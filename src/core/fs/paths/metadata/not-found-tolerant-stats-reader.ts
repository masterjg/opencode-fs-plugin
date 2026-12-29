import { FsError } from '../../../support/errors/fs-error.js';
import type { FsErrorCode } from '../../../support/errors/fs-error-code.js';
import { NO_VALUE } from '../../../support/no-value.js';
import type { Ro } from '../../../support/readonly/ro.js';
import type { Sandbox } from '../../../sandbox/lifecycle/sandbox.js';

import type { Stats } from 'node:fs';

const MISSING_CODE: FsErrorCode = 'not-found';

/** Reads optional sandbox metadata while propagating unexpected failures. */
export class NotFoundTolerantStatsReader {
  private readonly missingCode: FsErrorCode = MISSING_CODE;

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
