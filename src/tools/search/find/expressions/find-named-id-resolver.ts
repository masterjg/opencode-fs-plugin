import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Resolves find user and group names into ids or no-match sentinels.
 */
export class FindNamedIdResolver {
  private readonly identity: Ro<FileIdentityResolver>;

  /**
   * Creates a resolver backed by the identity resolver.
   *
   * @param identity The identity input.
   */
  public constructor(identity: Ro<FileIdentityResolver>) {
    this.identity = identity;
  }

  /**
   * Resolves a numeric user or group name into an id or no-match sentinel.
   *
   * @param value The value input.
   * @param kind The kind input.
   * @returns The resulting value.
   */
  public async resolve(
    value: string | undefined,
    kind: 'group' | 'user',
  ): Promise<number | null | undefined> {
    if (typeof value === 'undefined') {
      return NO_VALUE;
    }
    try {
      return await this.resolveNamedId(value, kind);
    } catch (error: unknown) {
      if (FsError.is(error) && error.code === 'invalid') {
        return null;
      }
      throw error;
    }
  }

  /**
   * Dispatches uid or gid name resolution to the identity resolver.
   *
   * @param value The value input.
   * @param kind The kind input.
   * @returns The resulting value.
   */
  private async resolveNamedId(value: string, kind: 'group' | 'user'): Promise<number> {
    return kind === 'user'
      ? await this.identity.resolveUid(value)
      : await this.identity.resolveGid(value);
  }
}
