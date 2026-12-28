import { FsError } from '@/core/support/errors/fs-error.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SessionOwnerResolving } from '@/tools/job/session-owner-resolving.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Resolves and validates the host session id from a run context. */
export class SessionOwner implements SessionOwnerResolving {
  private readonly zero: number = ZERO;

  public resolve(context: Ro<{ readonly sessionID?: unknown }>): string {
    const value: unknown = context.sessionID;
    if (typeof value !== 'string' || value.length === this.zero) {
      throw new FsError('background jobs require a non-empty session id.', 'invalid');
    }
    return value;
  }
}
