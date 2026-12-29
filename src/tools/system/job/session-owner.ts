import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { FsError } from '@/core/support/errors/fs-error.js';

/** Resolves and validates the host session id from a run context. */
export class SessionOwner {
  private readonly emptyLength: number = CollectionSizes.empty;

  public resolve(context: Readonly<{ readonly sessionID?: unknown }>): string {
    const value: unknown = context.sessionID;
    if (typeof value !== 'string' || value.length === this.emptyLength) {
      throw new FsError('background jobs require a non-empty session id.', 'invalid');
    }
    return value;
  }
}
