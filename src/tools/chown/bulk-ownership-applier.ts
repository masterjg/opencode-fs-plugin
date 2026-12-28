import type { ChownEntry } from './chown-entry.js';
import type { OwnerChanger } from './owner-changer.js';
import type { OwnershipApplication } from './ownership-application.js';
import type { OwnershipApplier } from './ownership-applier.js';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Bounded-parallel ownership applier delegating each entry change. */
export class BulkOwnershipApplier implements OwnershipApplier {
  private readonly changer: Ro<OwnerChanger>;

  public constructor(changer: Ro<OwnerChanger>) {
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
