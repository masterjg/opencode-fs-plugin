import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { findSupport } from '@support/tools/fs-read/find-support.js';
import { MatchFindType } from '@/tools/find/match-find-type.js';
import { ONE } from '@/core/support/numbers/one.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const OLD_DATE = new Date('2020-01-01T00:00:00.000Z');
const NEWER_DATE = new Date('2020-02-01T00:00:00.000Z');
const OLDER_DATE = new Date('2019-01-01T00:00:00.000Z');
const HOUR_MS = 3_600_000;
const TEN_DAYS_MS = 864_000_000;

it('matches newer and newerXY time fields', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    await findSupport.setTime(fixture, { date: OLD_DATE, relative: 'tree/a.txt' });
    await findSupport.setTime(fixture, { date: NEWER_DATE, relative: 'tree/b.log' });
    await findSupport.setTime(fixture, { date: OLDER_DATE, relative: 'tree/sub/c.txt' });
    const base = { paths: ['tree'] };
    const bBase = { ...base, name: 'b.log' };
    const cBase = { ...base, name: 'c.txt' };
    const newerTarget = [findSupport.path(fixture, 'tree/b.log')];
    const newer = await findSupport.invoke(fixture, { ...bBase, newer: 'tree/a.txt' });
    expect(findSupport.lines(newer)).toEqual(newerTarget);
    const older = await findSupport.invoke(fixture, { ...cBase, newer: 'tree/a.txt' });
    expect(findSupport.lines(older)).toEqual([]);
    const mm = await findSupport.invoke(fixture, { ...bBase, newerXY: 'mm:tree/a.txt' });
    expect(findSupport.lines(mm)).toEqual(newerTarget);
    const aa = await findSupport.invoke(fixture, { ...bBase, newerXY: 'aa:tree/a.txt' });
    expect(findSupport.lines(aa)).toEqual(newerTarget);
    const miss = await findSupport.invoke(fixture, { ...cBase, newerXY: 'mm:tree/a.txt' });
    expect(findSupport.lines(miss)).toEqual([]);
  });
});

it('accepts birth time newerXY predicates', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const base = { paths: ['tree'] };
    const cc = await findSupport.invoke(fixture, { ...base, newerXY: 'cc:tree/a.txt' });
    expect(typeof cc.metadata.found).toBe('number');
    const birth = await findSupport.invoke(fixture, { ...base, newerXY: 'BB:tree/a.txt' });
    expect(typeof birth.metadata.found).toBe('number');
  });
});

it('matches filesystem type predicates', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const file = findSupport.path(fixture, 'tree/a.txt');
    const stats = await fixture.lstat('tree/a.txt');
    const fsType = await new MatchFindType(fixture.runtime).filesystemType(
      file,
      new Map<string, string>(),
      stats.dev,
    );
    const matched = await findSupport.invoke(fixture, { fstype: fsType, paths: ['tree/a.txt'] });
    expect(matched.metadata).toEqual({ found: ONE });
    const mismatch = await findSupport.invoke(fixture, {
      fstype: 'definitely-not-a-fs',
      paths: ['tree/a.txt'],
    });
    expect(mismatch.metadata).toEqual({ found: ZERO });
  });
});

it('matches symlink targets with lname and ilname', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    const base = { paths: ['tree'] };
    const link = [findSupport.path(fixture, 'tree/link')];
    const lname = await findSupport.invoke(fixture, { ...base, lname: '*.txt' });
    expect(findSupport.lines(lname)).toEqual(link);
    const ilname = await findSupport.invoke(fixture, { ...base, ilname: 'A.TXT' });
    expect(findSupport.lines(ilname)).toEqual(link);
    const combined = await findSupport.invoke(fixture, {
      ...base,
      ilname: 'A.TXT',
      lname: '*.txt',
    });
    expect(findSupport.lines(combined)).toEqual(link);
    const miss = await findSupport.invoke(fixture, {
      ...base,
      ilname: '*.none',
      lname: '*.none',
    });
    expect(findSupport.lines(miss)).toEqual([]);
    const ilnameMiss = await findSupport.invoke(fixture, { ...base, ilname: '*.none' });
    expect(findSupport.lines(ilnameMiss)).toEqual([]);
  });
});

it('tolerates readlink failures while matching symlink targets', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.write('alpha.txt', 'alpha');
    await fixture.link('link', 'alpha.txt');
    const result = await findSupport.invoke(fixture, { lname: '*.txt', paths: ['.'] });
    expect(findSupport.lines(result)).toEqual([]);
  }, { runtimeOverrides: { readlink: errorSupport.failingFs('EACCES', 'readlink denied') } });
});

it('matches mtime and mmin age windows', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('ages');
    await fixture.write('ages/old.dat', 'old');
    await fixture.write('ages/new.dat', 'new');
    const now = fixture.runtime.now();
    await findSupport.setTime(fixture, { date: new Date(now - TEN_DAYS_MS), relative: 'ages/old.dat' });
    await findSupport.setTime(fixture, { date: new Date(now - HOUR_MS), relative: 'ages/new.dat' });
    const oldBase = { name: '*.dat', paths: ['ages'] };
    const oldPath = [findSupport.path(fixture, 'ages/old.dat')];
    const newPath = [findSupport.path(fixture, 'ages/new.dat')];
    const oldOnly = await findSupport.invoke(fixture, { ...oldBase, mtime: '+1' });
    expect(findSupport.lines(oldOnly)).toEqual(oldPath);
    const newOnly = await findSupport.invoke(fixture, { ...oldBase, mtime: '-1' });
    expect(findSupport.lines(newOnly)).toEqual(newPath);
    const minutesOld = await findSupport.invoke(fixture, { ...oldBase, mmin: '+120' });
    expect(findSupport.lines(minutesOld)).toEqual(oldPath);
    const minutesNew = await findSupport.invoke(fixture, { ...oldBase, mmin: '-120' });
    expect(findSupport.lines(minutesNew)).toEqual(newPath);
    const both = await findSupport.invoke(fixture, {
      ...oldBase,
      mmin: '-120',
      mtime: '+1',
    });
    expect(findSupport.lines(both)).toEqual([]);
  });
});

it('rejects invalid references and missing paths', async (): Promise<void> => {
  await findSupport.withSeededFixture(async (fixture): Promise<void> => {
    await expect(findSupport.invoke(fixture, { newerXY: 'bad', paths: ['tree'] }))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(findSupport.invoke(fixture, { newerXY: 'xx:tree/a.txt', paths: ['tree'] }))
      .rejects.toMatchObject({ code: 'invalid' });
    await expect(findSupport.invoke(fixture, { paths: ['missing'] }))
      .rejects.toMatchObject({ code: 'not-found' });
    await expect(findSupport.invoke(fixture, { newer: 'missing', paths: ['tree'] }))
      .rejects.toMatchObject({ code: 'not-found' });
    await expect(findSupport.invoke(fixture, { paths: ['tree'], samefile: 'missing' }))
      .rejects.toMatchObject({ code: 'not-found' });
  });
});
