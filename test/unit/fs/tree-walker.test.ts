import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { ConcurrencyLimits } from '@support/concurrency-limits.js';
import { treeWalkerSupport } from '@support/fs/tree-walker-support.js';

const IMMEDIATE_CHILD_DEPTH = 1;

it('walks recursively with hidden, maxDepth, and recursion controls', async (): Promise<void> => {
  await treeWalkerSupport.withWalk(treeWalkerSupport.seedWalk, async (walker, dir): Promise<void> => {
    const recursive = await walker.walkAll(dir);
    const names = treeWalkerSupport.namesOf(recursive);
    expect(names).toEqual(expect.arrayContaining([
      'a',
      'sub',
      'deep',
    ]));
    expect(names).not.toContain('.hidden');
    expect(names.indexOf('sub')).toBeLessThan(names.indexOf('deep'));
    const hidden = treeWalkerSupport.namesOf(
      await walker.walkAll(dir, { includeHidden: true, recursive: true }),
    );
    expect(hidden).toContain('.hidden');
    const limited = treeWalkerSupport.namesOf(
      await walker.walkAll(dir, { maxDepth: IMMEDIATE_CHILD_DEPTH, recursive: true }),
    );
    expect(limited).toEqual(expect.arrayContaining(['a', 'sub']));
    const flat = treeWalkerSupport.namesOf(
      await walker.walkAll(dir, { includeHidden: true, recursive: false }),
    );
    expect(flat).not.toContain('deep');
  });
});

it('follows symlinks when requested and skips missing targets', async (): Promise<void> => {
  await treeWalkerSupport.withWalk(treeWalkerSupport.seedLinks, async (walker, dir): Promise<void> => {
    const followed = await walker.walkAll(dir, { followSymlinks: true, recursive: true });
    expect(treeWalkerSupport.namesOf(followed)).toContain('inside');
    expect(treeWalkerSupport.namesOf(followed)).not.toContain('dangling');
    const plain = await walker.walkAll(dir, { recursive: true });
    expect(treeWalkerSupport.namesOf(plain)).toContain('dangling');
    expect(treeWalkerSupport.namesOf(plain)).not.toContain('inside');
  });
});

it('honors active and aborted signals with bounded concurrency', async (): Promise<void> => {
  await treeWalkerSupport.withWalk(treeWalkerSupport.seedWalk, async (walker, dir): Promise<void> => {
    const active = new AbortController();
    const entries = await walker.walkAll(dir, {
      concurrency: ConcurrencyLimits.sequential,
      recursive: true,
      signal: active.signal,
    });
    expect(entries).not.toHaveLength(CollectionSizes.empty);
    await expect(walker.walkAll(dir, { signal: AbortSignal.abort() }))
      .rejects.toMatchObject({ code: 'interrupted' });
  });
});

it('maps readdir and stat failures to stable fs errors', async (): Promise<void> => {
  await treeWalkerSupport.withWalkErrors(async (walker, fixture): Promise<void> => {
    await expect(walker.walkAll(fixture.missing)).rejects.toMatchObject({ code: 'not-found' });
    await expect(walker.walkAll(fixture.root, { followSymlinks: true }))
      .rejects.toMatchObject({ code: 'access' });
  });
});
