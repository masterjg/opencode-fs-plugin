import type { Entry as ChownEntry } from './entry.js';
import type { FileOwnerChanger } from './file-owner-changer.js';
import type { OwnershipApplication } from './ownership-application.js';

import type { Ro } from '@/core/support/readonly/ro.js';

/** Bounded-parallel ownership applier delegating each entry change. */
export class BulkOwnershipApplier {
  private readonly changer: FileOwnerChanger;

  public constructor(changer: FileOwnerChanger) {
    this.changer = changer;
  }

  public async apply(request: Ro<OwnershipApplication>): Promise<void> {
    const {
      ctx,
      entries,
      noDereference,
      ownership,
    } = request;
    await ctx.tasks.map({
      items: entries,
      mapper: async (entry: Ro<ChownEntry>): Promise<void> => await this.changer.change(
        entry,
        ownership,
        noDereference,
      ),
      signal: ctx.signal,
    });
  }
}
