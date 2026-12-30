import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { errorSupport } from '@support/error-support.js';
import type { Input as FindInput } from '@/tools/search/find/input.js';
import { support as findSupport } from '@support/tools/search/find/support.js';

const DELETED_MATCH_COUNT = 4;

const PATH_SEPARATOR_LENGTH = 1;

const ROOT_MAX_DEPTH = 0;

it('rejects incompatible action combinations', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const deleteBase: FindInput = { action: 'delete', paths: ['tree'] };
    await findSupport.rejectsInvalid(fixture, { ...deleteBase, printf: '%p\n' });
    await findSupport.rejectsInvalid(fixture, { ...deleteBase, print0: true });
    const trashBase: FindInput = { action: 'trash', paths: ['tree'] };
    await findSupport.rejectsInvalid(fixture, { ...trashBase, print0: true });
    await findSupport.rejectsInvalid(fixture, { paths: ['tree'], recursive: true });
    await findSupport.rejectsInvalid(fixture, { ...trashBase, recursive: true });
  });
});

it('allows safe empty delete and trash actions and recursive false', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const allowed = await findSupport.invoke(fixture, { paths: ['tree'], recursive: false });
    expect(typeof allowed.metadata.found).toBe('number');
    const emptyDelete = await findSupport.invoke(fixture, {
      action: 'delete',
      name: 'none',
      paths: ['tree'],
      print0: false,
    });
    expect(emptyDelete.metadata).toMatchObject({
      action: 'delete',
      found: CollectionSizes.empty,
    });
    expect(emptyDelete.metadata.removed).toEqual([]);
    const emptyTrash = await findSupport.invoke(fixture, {
      action: 'trash',
      name: 'none',
      paths: ['tree'],
    });
    expect(emptyTrash.metadata).toMatchObject({
      action: 'trash',
      found: CollectionSizes.empty,
    });
    expect(emptyTrash.metadata.trashed).toEqual([]);
  });
});

it('deletes matched files deepest-first without removing the starting directory', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const deleteBase: FindInput = { action: 'delete', paths: ['tree'] };
    const result = await findSupport.invoke(fixture, { ...deleteBase, name: '*.txt' });
    const names = [
      'tree/.hidden.txt',
      'tree/a.txt',
      'tree/empty.txt',
      'tree/sub/c.txt',
    ];
    const expected: string[] = names.map((name: string): string => findSupport.path(fixture, name));
    expect(result.metadata.action).toBe('delete');
    expect(result.metadata.found).toBe(DELETED_MATCH_COUNT);
    expect(result.metadata.removed).toEqual(expect.arrayContaining(expected));
    await Promise.all(expected.map(async (entry: string): Promise<void> => {
      const relative: string = entry.slice(fixture.root.length + PATH_SEPARATOR_LENGTH);
      expect(await fixture.exists(relative)).toBe(false);
    }));
    expect(await fixture.exists('tree')).toBe(true);
    expect(await fixture.exists('tree/b.log')).toBe(true);
    const requested = fixture.permission.requests.flat()
      .some((entry): boolean => entry.resource === 'tree/a.txt');
    expect(requested).toBe(true);
  });
});

it('removes matched directories only with recursive and keeps a starting directory', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const deleteBase: FindInput = {
      action: 'delete',
      name: 'empty-dir',
      paths: ['tree'],
    };
    await findSupport.rejectsCode(
      fixture,
      deleteBase,
      'not-file',
    );
    expect(await fixture.exists('tree/sub/empty-dir')).toBe(true);
    const removed = await findSupport.invoke(fixture, { ...deleteBase, recursive: true });
    expect(removed.metadata.removed).toEqual([findSupport.path(fixture, 'tree/sub/empty-dir')]);
    expect(await fixture.exists('tree/sub/empty-dir')).toBe(false);
    const root = await findSupport.invoke(fixture, {
      action: 'delete',
      maxDepth: ROOT_MAX_DEPTH,
      paths: ['tree'],
      recursive: true,
    });
    expect(root.metadata.removed).toEqual([]);
    expect(await fixture.exists('tree')).toBe(true);
  });
});

it('deletes a starting file, unlinks symlinks, and deduplicates overlapping roots', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const deleteBase: FindInput = { action: 'delete', paths: ['tree'] };
    const link = await findSupport.invoke(fixture, { ...deleteBase, name: 'link' });
    expect(link.metadata.removed).toEqual([findSupport.path(fixture, 'tree/link')]);
    expect(await fixture.exists('tree/a.txt')).toBe(true);
    const duplicate = await findSupport.invoke(fixture, {
      action: 'delete',
      name: 'a.txt',
      paths: ['tree', 'tree/a.txt'],
    });
    expect(duplicate.metadata.removed).toEqual([findSupport.path(fixture, 'tree/a.txt')]);
    expect(await fixture.exists('tree/a.txt')).toBe(false);
    await fixture.write('single.txt', 'one');
    const single = await findSupport.invoke(fixture, { action: 'delete', paths: ['single.txt'] });
    expect(single.metadata.removed).toEqual([findSupport.path(fixture, 'single.txt')]);
    expect(await fixture.exists('single.txt')).toBe(false);
  });
});

it('maps delete unlink failures', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.alphaStats(fixture);
    await findSupport.rejectsCode(
      fixture,
      { action: 'delete', paths: ['alpha.txt'] },
      'access',
    );
  }, { runtimeOverrides: { unlink: errorSupport.failingFs('EACCES', 'unlink denied') } });
});

it('maps recursive removal failures', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('tree/dir');
    await findSupport.rejectsCode(fixture, {
      action: 'delete',
      name: 'dir',
      paths: ['tree'],
      recursive: true,
    }, 'access');
  }, { runtimeOverrides: { rm: errorSupport.failingFs('EACCES', 'rm denied') } });
});
