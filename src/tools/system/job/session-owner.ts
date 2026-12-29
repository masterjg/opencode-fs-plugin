import { FsError } from '@/core/support/errors/fs-error.js';

import { ZERO } from '@/core/support/numbers/digits/zero.js';

/** Resolves and validates the host session id from a run context. */
export class SessionOwner {
  private readonly zero: number = ZERO;

  public resolve(context: Readonly<{ readonly sessionID?: unknown }>): string {
    const value: unknown = context.sessionID;
    if (typeof value !== 'string' || value.length === this.zero) {
      throw new FsError('background jobs require a non-empty session id.', 'invalid');
    }
    return value;
  }
}
