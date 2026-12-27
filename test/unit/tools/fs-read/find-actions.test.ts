import * as path from 'node:path';
import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { findSupport } from '@support/tools/fs-read/find-support.js';
import { FOUR } from '@/core/support/numbers/four.js';
import { ZERO } from '@/core/support/numbers/zero.js';

it('rejects incompatible action combinations', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    await findSupport.rejectsCode(fixture, { action: 'delete', paths: ['tree'], printf: '%p\\n' }, 'invalid');
    await findSupport.rejectsCode(fixture, { action: 'delete', paths: ['tree'], print0: true }, 'invalid');
    await findSupport.rejectsCode(fixture, { action: 'trash', paths: ['tree'], print0: true }, 'invalid');
    await findSupport.rejectsCode(fixture, { paths: ['tree'], recursive: true }, 'invalid');
    await findSupport.rejectsCode(fixture, { action: 'trash', paths: ['tree'], recursive: true }, 'invalid');
  });
});

it('allows safe empty delete and trash actions and recursive false', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    const allowed = await findSupport.invoke(fixture, { paths: ['tree'], recursive: false });
    expect(typeof allowed.metadata.found).toBe('number');
    const emptyDelete = await findSupport.invoke(fixture, {
      action: 'delete',
      name: 'none',
      paths: ['tree'],
      print0: false,
    });
    expect(emptyDelete.metadata).toEqual({
      action: 'delete',
      found: ZERO,
      removed: [],
    });
    const emptyTrash = await findSupport.invoke(fixture, {
      action: 'trash',
      name: 'none',
      paths: ['tree'],
    });
    expect(emptyTrash.metadata).toEqual({
      action: 'trash',
      found: ZERO,
      trashed: [],
    });
  });
});

it('deletes matched files deepest-first without removing the starting directory', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    const result = await findSupport.invoke(fixture, {
      action: 'delete',
      name: '*.txt',
      paths: ['tree'],
    });
    const expected: string[] = [
      path.join(fixture.root, 'tree', '.hidden.txt'),
      path.join(fixture.root, 'tree', 'a.txt'),
      path.join(fixture.root, 'tree', 'empty.txt'),
      path.join(fixture.root, 'tree', 'sub', 'c.txt'),
    ];
    expect(result.metadata.action).toBe('delete');
    expect(result.metadata.found).toBe(FOUR);
    expect(result.metadata.removed).toEqual(expect.arrayContaining(expected));
    await Promise.all(expected.map(async (entry: string): Promise<void> => {
      expect(await fixture.exists(path.relative(fixture.root, entry))).toBe(false);
    }));
    expect(await fixture.exists('tree')).toBe(true);
    expect(await fixture.exists('tree/b.log')).toBe(true);
    const requested = fixture.permission.requests
      .flat()
      .some((entry): boolean => entry.resource === 'tree/a.txt');
    expect(requested).toBe(true);
  });
});

it('removes matched directories only with recursive and keeps a starting directory', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    await findSupport.rejectsCode(fixture, {
      action: 'delete',
      name: 'empty-dir',
      paths: ['tree'],
    }, 'not-file');
    expect(await fixture.exists('tree/sub/empty-dir')).toBe(true);
    const removed = await findSupport.invoke(fixture, {
      action: 'delete',
      name: 'empty-dir',
      paths: ['tree'],
      recursive: true,
    });
    expect(removed.metadata.removed).toEqual([
      path.join(fixture.root, 'tree', 'sub', 'empty-dir'),
    ]);
    expect(await fixture.exists('tree/sub/empty-dir')).toBe(false);
    const root = await findSupport.invoke(fixture, {
      action: 'delete',
      maxDepth: ZERO,
      paths: ['tree'],
      recursive: true,
    });
    expect(root.metadata.removed).toEqual([]);
    expect(await fixture.exists('tree')).toBe(true);
  });
});

it('deletes a starting file, unlinks symlinks, and deduplicates overlapping roots', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    const link = await findSupport.invoke(fixture, {
      action: 'delete',
      name: 'link',
      paths: ['tree'],
    });
    expect(link.metadata.removed).toEqual([path.join(fixture.root, 'tree', 'link')]);
    expect(await fixture.exists('tree/a.txt')).toBe(true);
    const duplicate = await findSupport.invoke(fixture, {
      action: 'delete',
      name: 'a.txt',
      paths: ['tree', 'tree/a.txt'],
    });
    expect(duplicate.metadata.removed).toEqual([path.join(fixture.root, 'tree', 'a.txt')]);
    expect(await fixture.exists('tree/a.txt')).toBe(false);
    await fixture.write('single.txt', 'one');
    const single = await findSupport.invoke(fixture, { action: 'delete', paths: ['single.txt'] });
    expect(single.metadata.removed).toEqual([path.join(fixture.root, 'single.txt')]);
    expect(await fixture.exists('single.txt')).toBe(false);
  });
});

it('maps delete unlink and recursive removal failures', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await findSupport.rejectsCode(fixture, { action: 'delete', paths: ['alpha.txt'] }, 'access');
  }, { runtimeOverrides: { unlink: errorSupport.failingFs('EACCES', 'unlink denied') } });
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
