import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { support as findSupport } from '@support/tools/search/find/support.js';

const ROOT_MAX_DEPTH = 0;

const CHILD_MAX_DEPTH = 1;

const GRANDCHILD_MIN_DEPTH = 2;

const TREE_BASE = { paths: ['tree'] };

it('applies maxDepth, minDepth, root matching', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const rootOnly = await findSupport.invoke(fixture, { ...TREE_BASE, maxDepth: ROOT_MAX_DEPTH });
    expect(findSupport.text(rootOnly)).toBe('tree\n');
    expect(rootOnly.metadata).toEqual({ found: CollectionSizes.single });
    const rootMissBase = { ...TREE_BASE, name: 'none' };
    const rootMiss = await findSupport.invoke(fixture, {
      ...rootMissBase,
      maxDepth: ROOT_MAX_DEPTH,
    });
    expect(findSupport.text(rootMiss)).toBe('');
    const shallow = await findSupport.invoke(fixture, { ...TREE_BASE, maxDepth: CHILD_MAX_DEPTH });
    const shallowLines = findSupport.lines(shallow);
    expect(shallowLines).toContain(findSupport.path(fixture, 'tree/a.txt'));
    expect(shallowLines).not.toContain(findSupport.path(fixture, 'tree/sub/c.txt'));
    const deep = await findSupport.invoke(fixture, { ...TREE_BASE, minDepth: GRANDCHILD_MIN_DEPTH });
    const deepLines = findSupport.lines(deep);
    expect(deepLines).toContain(findSupport.path(fixture, 'tree/sub/c.txt'));
    expect(deepLines).not.toContain(findSupport.path(fixture, 'tree/a.txt'));
  });
});

it('sorts matched paths when sorting is enabled', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const base = { name: '*.txt', paths: ['tree'] };
    const sorted = await findSupport.invoke(fixture, { ...base, sort: true });
    expect(findSupport.lines(sorted)).toEqual([...findSupport.lines(sorted)].sort(
      (left: string, right: string): number => left.localeCompare(right),
    ));
    const unsorted = await findSupport.invoke(fixture, { ...base, sort: false });
    expect(findSupport.lines(unsorted)).toHaveLength(findSupport.lines(sorted).length);
  });
});

it('supports path aliases, default paths, and print0 output', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const single = await findSupport.invoke(fixture, { path: 'tree/a.txt' });
    expect(findSupport.text(single)).toBe('tree/a.txt\n');
    expect(single.metadata).toEqual({ found: CollectionSizes.single });
    const defaultPaths = await findSupport.invoke(fixture, { name: 'a.txt' });
    expect(findSupport.lines(defaultPaths)).toContain(findSupport.path(fixture, 'tree/a.txt'));
    const filePath = findSupport.path(fixture, 'tree/a.txt');
    const base = { name: 'a.txt', paths: ['tree'] };
    const nul = await findSupport.invoke(fixture, { ...base, print0: true });
    expect(findSupport.text(nul)).toBe(`${filePath}\0`);
    const newline = await findSupport.invoke(fixture, { ...base, print0: false });
    expect(findSupport.text(newline)).toBe(`${filePath}\n`);
  });
});

it('supports printf and explicit print output', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const filePath = findSupport.path(fixture, 'tree/a.txt');
    const base = { name: 'a.txt', paths: ['tree'] };
    const printf = await findSupport.invoke(fixture, { ...base, printf: '%p\n' });
    expect(findSupport.text(printf)).toBe(`${filePath}\n`);
    expect(printf.metadata).toEqual({ found: CollectionSizes.single });
    const explicitPrint = await findSupport.invoke(fixture, { ...base, action: 'print' });
    expect(explicitPrint.metadata).toEqual({ found: CollectionSizes.single });
  });
});

it('follows symlinked directories only when follow is enabled', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('target-dir');
    await fixture.write('target-dir/inside.txt', 'inside');
    await fixture.link('tree/dir-link', '../target-dir');
    const base = { name: 'inside.txt', paths: ['tree'] };
    const plain = await findSupport.invoke(fixture, base);
    expect(findSupport.lines(plain)).toEqual([]);
    const followed = await findSupport.invoke(fixture, { ...base, follow: true });
    expect(findSupport.lines(followed)).toEqual([findSupport.path(fixture, 'tree/dir-link/inside.txt')]);
    const falseFollow = await findSupport.invoke(fixture, { ...base, follow: false });
    expect(findSupport.lines(falseFollow)).toEqual([]);
  });
});
