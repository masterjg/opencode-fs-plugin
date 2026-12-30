import type { Entry as ChownEntry } from '@/tools/filesystem/modify/chown/entry.js';
import type { FileOwnerChanger } from '@/tools/filesystem/modify/chown/file-owner-changer.js';
import type { OwnershipApplication } from '@/tools/filesystem/modify/chown/ownership-application.js';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Bounded-parallel ownership applier delegating each entry change.
 */
export class BulkOwnershipApplier {
  private readonly changer: FileOwnerChanger;

  /**
   * Creates the bulk ownership applier instance.
   *
   * @param changer The changer input.
   */
  public constructor(changer: FileOwnerChanger) {
    this.changer = changer;
  }

  /**
   * Applies the configured value.
   *
   * @param request The request input.
   */
  public async apply(request: Ro<OwnershipApplication>): Promise<void> {
    const {
      ctx,
      entries,
      noDereference,
      ownership,
    } = request;
    await ctx.tasks.map({
      items: entries,

      /**
       * Handles the mapper operation.
       *
       * @param entry The entry input.
       */
      mapper: async (entry: Ro<ChownEntry>): Promise<void> => await this.changer.change(
        entry,
        ownership,
        noDereference,
      ),
      signal: ctx.signal,
    });
  }
}
