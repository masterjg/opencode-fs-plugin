import type { ChownEntry } from './chown-entry.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import type { ErrorNormalizer } from '@/core/support/errors/error-normalizer.js';
import type { OwnerChanger } from './owner-changer.js';
import type { Ownership } from './ownership.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

/** Runtime-backed chown syscall wrapper that preserves unaffected ids. */
export class FileOwnerChanger implements OwnerChanger {
  private readonly errors: Ro<ErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly runtime: Ro<Runtime>;

  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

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
