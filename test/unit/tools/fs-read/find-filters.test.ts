import * as path from 'node:path';
import { expect, it } from 'vitest';
import { findSupport } from '@support/tools/fs-read/find-support.js';
import { ONE } from '@/core/support/numbers/one.js';

it('matches uid, gid, user, and group predicates', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    const stats = await fixture.lstat('tree/a.txt');
    const target = [path.join(fixture.root, 'tree', 'a.txt')];
    const uid = await findSupport.invoke(fixture, { name: 'a.txt', paths: ['tree'], uid: stats.uid });
    expect(findSupport.lines(uid)).toEqual(target);
    const wrongUid = await findSupport.invoke(fixture, { name: 'a.txt', paths: ['tree'], uid: stats.uid + ONE });
    expect(findSupport.lines(wrongUid)).toEqual([]);
    const group = await findSupport.invoke(fixture, { gid: stats.gid, name: 'a.txt', paths: ['tree'] });
    expect(findSupport.lines(group)).toEqual(target);
    const wrongGid = await findSupport.invoke(fixture, { gid: stats.gid + ONE, name: 'a.txt', paths: ['tree'] });
    expect(findSupport.lines(wrongGid)).toEqual([]);
    const byUser = await findSupport.invoke(fixture, { name: 'a.txt', paths: ['tree'], user: String(stats.uid) });
    expect(findSupport.lines(byUser)).toEqual(target);
    const byGroup = await findSupport.invoke(fixture, { group: String(stats.gid), name: 'a.txt', paths: ['tree'] });
    expect(findSupport.lines(byGroup)).toEqual(target);
  });
});

it('matches links, inode, and samefile predicates', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    const stats = await fixture.lstat('tree/a.txt');
    const target = [path.join(fixture.root, 'tree', 'a.txt')];
    const links = await findSupport.invoke(fixture, { links: '+1', name: 'a.txt', paths: ['tree'] });
    expect(findSupport.lines(links)).toEqual(target);
    const exactLinks = await findSupport.invoke(fixture, { links: '1', name: 'a.txt', paths: ['tree'] });
    expect(findSupport.lines(exactLinks)).toEqual([]);
    const inode = await findSupport.invoke(fixture, { inum: stats.ino, name: 'a.txt', paths: ['tree'] });
    expect(findSupport.lines(inode)).toEqual(target);
    const wrongInode = await findSupport.invoke(fixture, {
      inum: stats.ino + ONE,
      name: 'a.txt',
      paths: ['tree'],
    });
    expect(findSupport.lines(wrongInode)).toEqual([]);
    const same = await findSupport.invoke(fixture, { name: 'hard', paths: ['tree'], samefile: 'tree/a.txt' });
    expect(findSupport.lines(same)).toEqual([path.join(fixture.root, 'tree', 'hard')]);
    const different = await findSupport.invoke(fixture, { name: 'b.log', paths: ['tree'], samefile: 'tree/a.txt' });
    expect(findSupport.lines(different)).toEqual([]);
  });
});

it('resolves unknown owner names without matches', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    const unknownUser = await findSupport.invoke(fixture, {
      name: 'a.txt',
      paths: ['tree'],
      user: 'definitely-not-a-user',
    });
    expect(findSupport.lines(unknownUser)).toEqual([]);
    const unknownGroup = await findSupport.invoke(fixture, {
      group: 'definitely-not-a-group',
      name: 'a.txt',
      paths: ['tree'],
    });
    expect(findSupport.lines(unknownGroup)).toEqual([]);
  });
});
