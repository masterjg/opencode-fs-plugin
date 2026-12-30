import { CollectionSizes } from '@/core/collection-sizes.js';
import { FsError } from '@/core/errors/fs-error.js';

/**
 * Resolves and validates the host session id from a run context.
 */
export class SessionOwner {
  private readonly emptyLength: number = CollectionSizes.empty;

  /**
   * Resolves the configured value.
   *
   * @param context The context input.
   * @returns The resulting value.
   */
  public resolve(context: Readonly<{ readonly sessionID?: unknown }>): string {
    const value: unknown = context.sessionID;
    if (typeof value !== 'string' || value.length === this.emptyLength) {
      throw new FsError('background jobs require a non-empty session id.', 'invalid');
    }
    return value;
  }
}
