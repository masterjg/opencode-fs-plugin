import * as path from 'node:path';
import { expect, it } from 'vitest';
import { FindSchema } from '@/tools/find/find-schema.js';
import { findSupport } from '@support/tools/fs-read/find-support.js';
import { FindTool } from '@/tools/find-tool.js';
import { ONE } from '@/core/support/numbers/one.js';
import { TWO } from '@/core/support/numbers/two.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const FILE_MODE = 0o644;

it('exposes find tool metadata and schema fields', (): void => {
  const tool = new FindTool();
  expect(tool.name).toBe('find');
  expect(tool.mutates).toBe(true);
  expect(tool.pipeable).toBe(false);
  expect(tool.description).toContain('-newerXY');
  expect(tool.description.endsWith('the starting directory itself is never removed.')).toBe(true);
  expect(tool.schema).toMatchObject({ additionalProperties: false, type: 'object' });
  const schema: string = JSON.stringify(new FindSchema().schema);
  expect(schema).toContain('"pathPattern"');
  expect(schema).toContain('"printf"');
  expect(schema).toContain('"newerXY"');
});

it('matches filename patterns, iname, and hidden entries', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    const named = await findSupport.invoke(fixture, { name: '*.txt', paths: ['tree'] });
    expect(findSupport.lines(named)).toContain(path.join(fixture.root, 'tree', '.hidden.txt'));
    expect(findSupport.lines(named)).not.toContain(path.join(fixture.root, 'tree', 'b.log'));
    expect(typeof named.metadata.found).toBe('number');
    const folded = await findSupport.invoke(fixture, { iname: 'A.TXT', paths: ['tree'] });
    expect(findSupport.lines(folded)).toEqual([path.join(fixture.root, 'tree', 'a.txt')]);
    const missing = await findSupport.invoke(fixture, { name: '*.zzz', paths: ['tree'] });
    expect(findSupport.text(missing)).toBe('');
    expect(missing.metadata).toEqual({ found: ZERO });
  });
});

it('matches path globs and full-path regexes', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    const pathGlob = await findSupport.invoke(fixture, { pathPattern: '*sub*', paths: ['tree'] });
    expect(findSupport.lines(pathGlob)).toContain(path.join(fixture.root, 'tree', 'sub', 'c.txt'));
    expect(findSupport.lines(pathGlob)).not.toContain(path.join(fixture.root, 'tree', 'a.txt'));
    const regex = await findSupport.invoke(fixture, { paths: ['tree'], regex: 'a\\.txt$' });
    expect(findSupport.lines(regex)).toEqual([path.join(fixture.root, 'tree', 'a.txt')]);
    const iregex = await findSupport.invoke(fixture, { iregex: 'B\\.LOG$', paths: ['tree'] });
    expect(findSupport.lines(iregex)).toEqual([path.join(fixture.root, 'tree', 'b.log')]);
    const miss = await findSupport.invoke(fixture, { pathPattern: '*zzz*', paths: ['tree'] });
    expect(findSupport.lines(miss)).toEqual([]);
  });
});

it('matches entry types, sizes, and empty entries', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    const dirs = await findSupport.invoke(fixture, { paths: ['tree'], type: 'd' });
    expect(findSupport.lines(dirs)).toContain(path.join(fixture.root, 'tree', 'sub'));
    expect(findSupport.lines(dirs)).not.toContain(path.join(fixture.root, 'tree', 'a.txt'));
    const links = await findSupport.invoke(fixture, { paths: ['tree'], type: 'l' });
    expect(findSupport.lines(links)).toContain(path.join(fixture.root, 'tree', 'link'));
    const files = await findSupport.invoke(fixture, { paths: ['tree'], type: 'f' });
    expect(findSupport.lines(files)).toContain(path.join(fixture.root, 'tree', 'a.txt'));
    const oneByte = await findSupport.invoke(fixture, { paths: ['tree'], size: '1c', type: 'f' });
    expect(findSupport.lines(oneByte)).toContain(path.join(fixture.root, 'tree', 'sub', 'c.txt'));
    const larger = await findSupport.invoke(fixture, { paths: ['tree'], size: '+4c', type: 'f' });
    expect(findSupport.lines(larger)).toContain(path.join(fixture.root, 'tree', 'a.txt'));
    const smaller = await findSupport.invoke(fixture, { paths: ['tree'], size: '-1c', type: 'f' });
    expect(findSupport.lines(smaller)).toContain(path.join(fixture.root, 'tree', 'empty.txt'));
  });
});

it('matches unitless size, empty predicates, invalid sizes, and permissions', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    await fixture.chmod('tree/sub/c.txt', FILE_MODE);
    const unitless = await findSupport.invoke(fixture, { name: 'c.txt', paths: ['tree'], size: '1' });
    expect(findSupport.lines(unitless)).toEqual([path.join(fixture.root, 'tree', 'sub', 'c.txt')]);
    const empty = await findSupport.invoke(fixture, { empty: true, paths: ['tree'] });
    expect(findSupport.lines(empty)).toContain(path.join(fixture.root, 'tree', 'empty.txt'));
    expect(findSupport.lines(empty)).toContain(path.join(fixture.root, 'tree', 'sub', 'empty-dir'));
    const notEmpty = await findSupport.invoke(fixture, { empty: false, paths: ['tree'] });
    expect(findSupport.lines(notEmpty)).toContain(path.join(fixture.root, 'tree', 'a.txt'));
    const mode = await findSupport.invoke(fixture, { name: 'c.txt', paths: ['tree'], perm: '644' });
    expect(findSupport.lines(mode)).toEqual([path.join(fixture.root, 'tree', 'sub', 'c.txt')]);
    const badMode = await findSupport.invoke(fixture, { name: 'c.txt', paths: ['tree'], perm: '600' });
    expect(findSupport.lines(badMode)).toEqual([]);
    await expect(findSupport.invoke(fixture, { paths: ['tree'], size: 'bogus' }))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});

it('applies maxDepth, minDepth, root matching, and sorting', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    const rootOnly = await findSupport.invoke(fixture, { maxDepth: ZERO, paths: ['tree'] });
    expect(findSupport.text(rootOnly)).toBe('tree\n');
    expect(rootOnly.metadata).toEqual({ found: ONE });
    const rootMiss = await findSupport.invoke(fixture, { maxDepth: ZERO, name: 'none', paths: ['tree'] });
    expect(findSupport.text(rootMiss)).toBe('');
    const shallow = await findSupport.invoke(fixture, { maxDepth: ONE, paths: ['tree'] });
    expect(findSupport.lines(shallow)).toContain(path.join(fixture.root, 'tree', 'a.txt'));
    expect(findSupport.lines(shallow)).not.toContain(path.join(fixture.root, 'tree', 'sub', 'c.txt'));
    const deep = await findSupport.invoke(fixture, { minDepth: TWO, paths: ['tree'] });
    expect(findSupport.lines(deep)).toContain(path.join(fixture.root, 'tree', 'sub', 'c.txt'));
    expect(findSupport.lines(deep)).not.toContain(path.join(fixture.root, 'tree', 'a.txt'));
    const sorted = await findSupport.invoke(fixture, { name: '*.txt', paths: ['tree'], sort: true });
    expect(findSupport.lines(sorted)).toEqual([...findSupport.lines(sorted)].sort((a, b) => a.localeCompare(b)));
    const unsorted = await findSupport.invoke(fixture, { name: '*.txt', paths: ['tree'], sort: false });
    expect(findSupport.lines(unsorted)).toHaveLength(findSupport.lines(sorted).length);
  });
});

it('supports path aliases, default paths, print0, and printf output', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    const single = await findSupport.invoke(fixture, { path: 'tree/a.txt' });
    expect(findSupport.text(single)).toBe('tree/a.txt\n');
    expect(single.metadata).toEqual({ found: ONE });
    const defaultPaths = await findSupport.invoke(fixture, { name: 'a.txt' });
    expect(findSupport.lines(defaultPaths)).toContain(path.join(fixture.root, 'tree', 'a.txt'));
    const filePath = path.join(fixture.root, 'tree', 'a.txt');
    const nul = await findSupport.invoke(fixture, { name: 'a.txt', paths: ['tree'], print0: true });
    expect(findSupport.text(nul)).toBe(`${filePath}\0`);
    const newline = await findSupport.invoke(fixture, { name: 'a.txt', paths: ['tree'], print0: false });
    expect(findSupport.text(newline)).toBe(`${filePath}\n`);
    const printf = await findSupport.invoke(fixture, { name: 'a.txt', paths: ['tree'], printf: '%p\\n' });
    expect(findSupport.text(printf)).toBe(`${filePath}\n`);
    expect(printf.metadata).toEqual({ found: ONE });
    const explicitPrint = await findSupport.invoke(fixture, {
      action: 'print',
      name: 'a.txt',
      paths: ['tree'],
    });
    expect(explicitPrint.metadata).toEqual({ found: ONE });
  });
});

it('follows symlinked directories only when follow is enabled', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    await fixture.mkdir('target-dir');
    await fixture.write('target-dir/inside.txt', 'inside');
    await fixture.link('tree/dir-link', '../target-dir');
    const plain = await findSupport.invoke(fixture, { name: 'inside.txt', paths: ['tree'] });
    expect(findSupport.lines(plain)).toEqual([]);
    const followed = await findSupport.invoke(fixture, {
      follow: true,
      name: 'inside.txt',
      paths: ['tree'],
    });
    expect(findSupport.lines(followed)).toEqual([
      path.join(fixture.root, 'tree', 'dir-link', 'inside.txt'),
    ]);
    const falseFollow = await findSupport.invoke(fixture, {
      follow: false,
      name: 'inside.txt',
      paths: ['tree'],
    });
    expect(findSupport.lines(falseFollow)).toEqual([]);
  });
});
