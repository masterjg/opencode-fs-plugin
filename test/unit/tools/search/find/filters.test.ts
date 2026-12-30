import { expect, it } from 'vitest';
import { support as findSupport } from '@support/tools/search/find/support.js';

const DIFFERENT_ID_OFFSET = 1;

const BASE_INPUT = {
  name: 'a.txt',
  paths: ['tree'],
};

it('matches uid, gid, user, and group predicates', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const stats = await fixture.lstat('tree/a.txt');
    const target = [findSupport.path(fixture, 'tree/a.txt')];
    const uid = await findSupport.invoke(fixture, { ...BASE_INPUT, uid: stats.uid });
    expect(findSupport.lines(uid)).toEqual(target);
    const wrongUid = await findSupport.invoke(fixture, {
      ...BASE_INPUT,
      uid: stats.uid + DIFFERENT_ID_OFFSET,
    });
    expect(findSupport.lines(wrongUid)).toEqual([]);
    const group = await findSupport.invoke(fixture, { ...BASE_INPUT, gid: stats.gid });
    expect(findSupport.lines(group)).toEqual(target);
    const wrongGid = await findSupport.invoke(fixture, {
      ...BASE_INPUT,
      gid: stats.gid + DIFFERENT_ID_OFFSET,
    });
    expect(findSupport.lines(wrongGid)).toEqual([]);
    const byUser = await findSupport.invoke(fixture, { ...BASE_INPUT, user: String(stats.uid) });
    expect(findSupport.lines(byUser)).toEqual(target);
    const byGroup = await findSupport.invoke(fixture, { ...BASE_INPUT, group: String(stats.gid) });
    expect(findSupport.lines(byGroup)).toEqual(target);
  });
});

it('matches links, inode, and samefile predicates', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const target = [findSupport.path(fixture, 'tree/a.txt')];
    const stats = await fixture.lstat('tree/a.txt');
    const links = await findSupport.invoke(fixture, { ...BASE_INPUT, links: '+1' });
    expect(findSupport.lines(links)).toEqual(target);
    const exactLinks = await findSupport.invoke(fixture, { ...BASE_INPUT, links: '1' });
    expect(findSupport.lines(exactLinks)).toEqual([]);
    const inode = await findSupport.invoke(fixture, { ...BASE_INPUT, inum: stats.ino });
    expect(findSupport.lines(inode)).toEqual(target);
    const wrongInode = await findSupport.invoke(fixture, {
      ...BASE_INPUT,
      inum: stats.ino + DIFFERENT_ID_OFFSET,
    });
    expect(findSupport.lines(wrongInode)).toEqual([]);
    const same = await findSupport.invoke(fixture, {
      name: 'hard',
      paths: ['tree'],
      samefile: 'tree/a.txt',
    });
    expect(findSupport.lines(same)).toEqual([findSupport.path(fixture, 'tree/hard')]);
    const different = await findSupport.invoke(fixture, {
      name: 'b.log',
      paths: ['tree'],
      samefile: 'tree/a.txt',
    });
    expect(findSupport.lines(different)).toEqual([]);
  });
});

it('resolves unknown owner names without matches', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const unknownUser = await findSupport.invoke(fixture, {
      ...BASE_INPUT,
      user: 'definitely-not-a-user',
    });
    expect(findSupport.lines(unknownUser)).toEqual([]);
    const unknownGroup = await findSupport.invoke(fixture, {
      ...BASE_INPUT,
      group: 'definitely-not-a-group',
    });
    expect(findSupport.lines(unknownGroup)).toEqual([]);
  });
});
