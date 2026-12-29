import { expect, it } from 'vitest';
import { findSupport } from '@support/tools/search/find-support.js';
import { ONE } from '@/core/support/numbers/digits/one.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

it('applies maxDepth, minDepth, root matching', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const base = { paths: ['tree'] };
    const rootOnly = await findSupport.invoke(fixture, { ...base, maxDepth: ZERO });
    expect(findSupport.text(rootOnly)).toBe('tree\n');
    expect(rootOnly.metadata).toEqual({ found: ONE });
    const rootMissBase = { ...base, name: 'none' };
    const rootMiss = await findSupport.invoke(fixture, { ...rootMissBase, maxDepth: ZERO });
    expect(findSupport.text(rootMiss)).toBe('');
    const shallow = await findSupport.invoke(fixture, { ...base, maxDepth: ONE });
    const shallowLines = findSupport.lines(shallow);
    expect(shallowLines).toContain(findSupport.path(fixture, 'tree/a.txt'));
    expect(shallowLines).not.toContain(findSupport.path(fixture, 'tree/sub/c.txt'));
    const deep = await findSupport.invoke(fixture, { ...base, minDepth: TWO });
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
    expect(single.metadata).toEqual({ found: ONE });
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
    expect(printf.metadata).toEqual({ found: ONE });
    const explicitPrint = await findSupport.invoke(fixture, { ...base, action: 'print' });
    expect(explicitPrint.metadata).toEqual({ found: ONE });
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
