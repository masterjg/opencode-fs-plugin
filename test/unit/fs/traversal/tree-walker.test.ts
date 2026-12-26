import { expect, it } from 'vitest';
import {
  namesOf,
  seedLinks,
  seedWalk,
  withWalk,
  withWalkErrors,
} from '../../../support/fs/tree-walker-support.js';
import { ONE } from '@/core/support/numbers/one.js';
import { ZERO } from '@/core/support/numbers/zero.js';

it('walks recursively with hidden, maxDepth, and recursion controls', async (): Promise<void> => {
  await withWalk(seedWalk, async (walker, dir): Promise<void> => {
    const recursive = await walker.walkAll(dir);
    expect(namesOf(recursive)).toEqual(expect.arrayContaining([
      'a',
      'sub',
      'deep',
    ]));
    expect(namesOf(recursive)).not.toContain('.hidden');
    expect(namesOf(recursive).indexOf('sub')).toBeLessThan(namesOf(recursive).indexOf('deep'));
    expect(namesOf(await walker.walkAll(dir, { includeHidden: true, recursive: true }))).toContain('.hidden');
    expect(namesOf(await walker.walkAll(dir, { maxDepth: ONE, recursive: true }))).toEqual(
      expect.arrayContaining(['a', 'sub']),
    );
    expect(namesOf(await walker.walkAll(dir, { includeHidden: true, recursive: false }))).not.toContain('deep');
  });
});

it('follows symlinks when requested and skips missing targets', async (): Promise<void> => {
  await withWalk(seedLinks, async (walker, dir): Promise<void> => {
    const followed = await walker.walkAll(dir, { followSymlinks: true, recursive: true });
    expect(namesOf(followed)).toContain('inside');
    expect(namesOf(followed)).not.toContain('dangling');
    const plain = await walker.walkAll(dir, { recursive: true });
    expect(namesOf(plain)).toContain('dangling');
    expect(namesOf(plain)).not.toContain('inside');
  });
});

it('honors active and aborted signals with bounded concurrency', async (): Promise<void> => {
  await withWalk(seedWalk, async (walker, dir): Promise<void> => {
    const active = new AbortController();
    const entries = await walker.walkAll(dir, {
      concurrency: ONE,
      recursive: true,
      signal: active.signal,
    });
    expect(entries).not.toHaveLength(ZERO);
    await expect(walker.walkAll(dir, { signal: AbortSignal.abort() }))
      .rejects.toMatchObject({ code: 'interrupted' });
  });
});

it('maps readdir and stat failures to stable fs errors', async (): Promise<void> => {
  await withWalkErrors(async (walker, fixture): Promise<void> => {
    await expect(walker.walkAll(fixture.missing)).rejects.toMatchObject({ code: 'not-found' });
    await expect(walker.walkAll(fixture.root, { followSymlinks: true }))
      .rejects.toMatchObject({ code: 'access' });
  });
});
