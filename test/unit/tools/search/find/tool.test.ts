import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { Input as FindInput } from '@/tools/search/find/input.js';
import { Schema as FindSchema } from '@/tools/search/find/schema.js';
import { support as findSupport } from '@support/tools/search/find/support.js';
import { FindTool } from '@/tools/search/find-tool.js';

const FILE_MODE = 0o644;

const CHILD_MIN_DEPTH = 1;

const TREE_BASE = { paths: ['tree'] };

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
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const named = await findSupport.invoke(fixture, { ...TREE_BASE, name: '*.txt' });
    const lines = findSupport.lines(named);
    expect(lines).toContain(findSupport.path(fixture, 'tree/.hidden.txt'));
    expect(lines).not.toContain(findSupport.path(fixture, 'tree/b.log'));
    expect(typeof named.metadata.found).toBe('number');
    const folded = await findSupport.invoke(fixture, { ...TREE_BASE, iname: 'A.TXT' });
    expect(findSupport.lines(folded)).toEqual([findSupport.path(fixture, 'tree/a.txt')]);
    const missing = await findSupport.invoke(fixture, { ...TREE_BASE, name: '*.zzz' });
    expect(findSupport.text(missing)).toBe('');
    expect(missing.metadata).toEqual({ found: CollectionSizes.empty });
  });
});

it('includes the starting directory itself unless excluded by minDepth', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const tree = await findSupport.invoke(fixture, { paths: ['tree'], type: 'd' });
    expect(findSupport.lines(tree)).toContain('tree');
    const current = await findSupport.invoke(fixture, { paths: ['.'] });
    expect(findSupport.lines(current)).toContain('.');
    const deeper = await findSupport.invoke(fixture, {
      minDepth: CHILD_MIN_DEPTH,
      paths: ['tree'],
      type: 'd',
    });
    expect(findSupport.lines(deeper)).not.toContain('tree');
  });
});

it('matches lname and ilname wildcards against slashed symlink targets', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    await fixture.link('abs-link', findSupport.path(fixture, 'tree/a.txt'));
    const base = { paths: ['abs-link'] };
    expect(findSupport.lines(await findSupport.invoke(fixture, {
      ...base,
      lname: '*a.txt',
    }))).toEqual(['abs-link']);
    expect(findSupport.lines(await findSupport.invoke(fixture, {
      ...base,
      lname: '*/a.txt',
    }))).toEqual(['abs-link']);
    expect(findSupport.lines(await findSupport.invoke(fixture, {
      ...base,
      ilname: '*A.TXT',
    }))).toEqual(['abs-link']);
  });
});

it('matches path globs and full-path regexes', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const pathGlob = await findSupport.invoke(fixture, { ...TREE_BASE, pathPattern: '*sub*' });
    const globLines = findSupport.lines(pathGlob);
    expect(globLines).toContain(findSupport.path(fixture, 'tree/sub/c.txt'));
    expect(globLines).not.toContain(findSupport.path(fixture, 'tree/a.txt'));
    const regex = await findSupport.invoke(fixture, { ...TREE_BASE, regex: 'a\\.txt$' });
    expect(findSupport.lines(regex)).toEqual([findSupport.path(fixture, 'tree/a.txt')]);
    const iregex = await findSupport.invoke(fixture, { ...TREE_BASE, iregex: 'B\\.LOG$' });
    expect(findSupport.lines(iregex)).toEqual([findSupport.path(fixture, 'tree/b.log')]);
    const miss = await findSupport.invoke(fixture, { ...TREE_BASE, pathPattern: '*zzz*' });
    expect(findSupport.lines(miss)).toEqual([]);
  });
});

it('matches entry types, sizes, and empty entries', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const base: FindInput = { paths: ['tree'] };
    const filesBase: FindInput = { ...base, type: 'f' };
    const dirs = await findSupport.invoke(fixture, { ...base, type: 'd' });
    const dirLines = findSupport.lines(dirs);
    expect(dirLines).toContain(findSupport.path(fixture, 'tree/sub'));
    expect(dirLines).not.toContain(findSupport.path(fixture, 'tree/a.txt'));
    const links = await findSupport.invoke(fixture, { ...base, type: 'l' });
    expect(findSupport.lines(links)).toContain(findSupport.path(fixture, 'tree/link'));
    const files = await findSupport.invoke(fixture, filesBase);
    expect(findSupport.lines(files)).toContain(findSupport.path(fixture, 'tree/a.txt'));
    const oneByte = await findSupport.invoke(fixture, { ...filesBase, size: '1c' });
    expect(findSupport.lines(oneByte)).toContain(findSupport.path(fixture, 'tree/sub/c.txt'));
    const larger = await findSupport.invoke(fixture, { ...filesBase, size: '+4c' });
    expect(findSupport.lines(larger)).toContain(findSupport.path(fixture, 'tree/a.txt'));
    const smaller = await findSupport.invoke(fixture, { ...filesBase, size: '-1c' });
    expect(findSupport.lines(smaller)).toContain(findSupport.path(fixture, 'tree/empty.txt'));
  });
});

it('matches unitless size, empty predicates, invalid sizes, and permissions', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    await fixture.chmod('tree/sub/c.txt', FILE_MODE);
    const base: FindInput = { paths: ['tree'] };
    const cBase: FindInput = { name: 'c.txt', paths: ['tree'] };
    const unitless = await findSupport.invoke(fixture, { ...cBase, size: '1' });
    expect(findSupport.lines(unitless)).toEqual([findSupport.path(fixture, 'tree/sub/c.txt')]);
    const empty = await findSupport.invoke(fixture, { ...base, empty: true });
    const emptyLines = findSupport.lines(empty);
    expect(emptyLines).toContain(findSupport.path(fixture, 'tree/empty.txt'));
    expect(emptyLines).toContain(findSupport.path(fixture, 'tree/sub/empty-dir'));
    const notEmpty = await findSupport.invoke(fixture, { ...base, empty: false });
    expect(findSupport.lines(notEmpty)).toContain(findSupport.path(fixture, 'tree/a.txt'));
    const mode = await findSupport.invoke(fixture, { ...cBase, perm: '644' });
    expect(findSupport.lines(mode)).toEqual([findSupport.path(fixture, 'tree/sub/c.txt')]);
    const badMode = await findSupport.invoke(fixture, { ...cBase, perm: '600' });
    expect(findSupport.lines(badMode)).toEqual([]);
    await expect(findSupport.invoke(fixture, { ...base, size: 'bogus' }))
      .rejects.toMatchObject({ code: 'invalid' });
  });
});
