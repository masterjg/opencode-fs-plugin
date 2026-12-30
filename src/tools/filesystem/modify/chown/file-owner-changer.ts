import type { Entry as ChownEntry } from '@/tools/filesystem/modify/chown/entry.js';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import type { Normalizer as ErrorNormalizer } from '@/core/errors/normalizer.js';
import type { Ownership } from '@/tools/filesystem/modify/chown/ownership.js';
import type { Ro } from '@/core/readonly/ro.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';

/**
 * Runtime-backed chown syscall wrapper that preserves unaffected ids.
 */
export class FileOwnerChanger extends RuntimeService {
  private readonly errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer();

  /**
   * Handles the change operation.
   *
   * @param entry The entry input.
   * @param ownership The ownership input.
   * @param noDereference The no dereference input.
   */
  public async change(
    entry: Ro<ChownEntry>,
    ownership: Ro<Ownership>,
    noDereference: boolean,
  ): Promise<void> {
    try {
      const stats = await this.runtime.fs.lstat(entry.full);
      const nextUid: number = ownership.uid ?? stats.uid;
      const nextGid: number = ownership.gid ?? stats.gid;
      if (noDereference) {
        await this.runtime.fs.lchown(
          entry.full,
          nextUid,
          nextGid,
        );
        return;
      }
      await this.runtime.fs.chown(
        entry.full,
        nextUid,
        nextGid,
      );
    } catch (error: unknown) {
      throw this.errors.from(error);
    }
  }
}
