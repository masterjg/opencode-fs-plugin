import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ConcurrencyLimits } from '@support/concurrency-limits.js';
import { support as copySupport } from '@support/fs/copy/support.js';

it('skips existing symlink destinations under no-clobber', async (): Promise<void> => {
  await copySupport.withCopyFixture(async (fixture): Promise<void> => {
    const source: string = await fixture.symlink('source-link', 'target');
    const existing: string = await fixture.symlink('existing-link', 'old');
    const quiet: number = await fixture.treeCopier.copyTree(source, existing, {
      concurrency: ConcurrencyLimits.sequential,
      dereference: false,
      noClobber: true,
    });
    expect(quiet).toBe(CollectionSizes.empty);
    const skip = copySupport.counter();
    const options = {
      concurrency: ConcurrencyLimits.sequential,
      dereference: false,
      noClobber: true,
      onSkip: skip.onSkip,
    };
    const skippedCount: number = await fixture.treeCopier.copyTree(
      source,
      existing,
      options,
    );
    expect(skippedCount).toEqual(CollectionSizes.empty);
    expect(skip.count()).toBe(CollectionSizes.single);
  });
});
