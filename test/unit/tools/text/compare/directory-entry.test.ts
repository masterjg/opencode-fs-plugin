import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { Entry as DiffDirectoryEntry } from '@/tools/text/compare/diff/directory/entry.js';
import { SequenceIndexes } from '@/core/support/sequence-indexes.js';
import { toolRunnerSupport as textToolSupport } from '@support/tools/text/tool-runner-support.js';

it('collects directory names with and without excludes', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx): Promise<void> => {
    await fixture.write('left/a.txt', 'a');
    await fixture.write('left/skip.txt', 's');
    await fixture.write('right/b.txt', 'b');
    const entries = new DiffDirectoryEntry();
    const dirs = [`${fixture.root}/left`, `${fixture.root}/right`];
    const filtered = await entries.collectNames(
      ctx,
      {
        exclude: ['s*'],
        left: dirs[SequenceIndexes.first] ?? '',
        right: dirs[SequenceIndexes.next] ?? '',
      },
      dirs,
    );
    expect([...filtered]).toEqual(['a.txt', 'b.txt']);
    const all = await entries.collectNames(
      ctx,
      { left: dirs[SequenceIndexes.first] ?? '', right: dirs[SequenceIndexes.next] ?? '' },
      dirs,
    );
    expect([...all].sort()).toEqual([
      'a.txt',
      'b.txt',
      'skip.txt',
    ]);
  });
});

it('builds missing entries for both directory sides', (): void => {
  const entries = new DiffDirectoryEntry();
  const pair = { left: 'L', right: 'R' };
  expect(entries.missingItem(
    pair,
    'x',
    true,
  )).toEqual({ kind: 'text', text: 'Only in L: x\n' });
  expect(entries.missingItem(
    pair,
    'x',
    false,
  )).toEqual({ kind: 'text', text: 'Only in R: x\n' });
});

it('reads regular files and authorizes symlink referents', async (): Promise<void> => {
  await textToolSupport.withContext(async (fixture, ctx, permission): Promise<void> => {
    await fixture.write('left/a.txt', 'a');
    const entries = new DiffDirectoryEntry();
    expect((await entries.readFile(ctx, `${fixture.root}/left/a.txt`)).toString()).toBe('a');
    const link = await fixture.link('link.txt', 'left/a.txt');
    expect((await entries.readFile(ctx, link)).toString()).toBe('a');
    expect(permission.requests).toHaveLength(CollectionSizes.single);
    const requestEntry = permission.requests.at(SequenceIndexes.first)?.at(SequenceIndexes.first);
    expect(requestEntry?.boundary).toBe(`${fixture.root}/left`);
  });
});
