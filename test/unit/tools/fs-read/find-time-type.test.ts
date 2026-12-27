import * as path from 'node:path';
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
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    await fixture.utimes('tree/a.txt', OLD_DATE, OLD_DATE);
    await fixture.utimes('tree/b.log', NEWER_DATE, NEWER_DATE);
    await fixture.utimes('tree/sub/c.txt', OLDER_DATE, OLDER_DATE);
    const newerTarget = [path.join(fixture.root, 'tree', 'b.log')];
    const newer = await findSupport.invoke(fixture, { name: 'b.log', newer: 'tree/a.txt', paths: ['tree'] });
    expect(findSupport.lines(newer)).toEqual(newerTarget);
    const older = await findSupport.invoke(fixture, { name: 'c.txt', newer: 'tree/a.txt', paths: ['tree'] });
    expect(findSupport.lines(older)).toEqual([]);
    const mm = await findSupport.invoke(fixture, { name: 'b.log', newerXY: 'mm:tree/a.txt', paths: ['tree'] });
    expect(findSupport.lines(mm)).toEqual(newerTarget);
    const aa = await findSupport.invoke(fixture, { name: 'b.log', newerXY: 'aa:tree/a.txt', paths: ['tree'] });
    expect(findSupport.lines(aa)).toEqual(newerTarget);
    const miss = await findSupport.invoke(fixture, { name: 'c.txt', newerXY: 'mm:tree/a.txt', paths: ['tree'] });
    expect(findSupport.lines(miss)).toEqual([]);
    const cc = await findSupport.invoke(fixture, { newerXY: 'cc:tree/a.txt', paths: ['tree'] });
    expect(typeof cc.metadata.found).toBe('number');
    const birth = await findSupport.invoke(fixture, { newerXY: 'BB:tree/a.txt', paths: ['tree'] });
    expect(typeof birth.metadata.found).toBe('number');
  });
});

it('matches filesystem type predicates', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    const file: string = path.join(fixture.root, 'tree', 'a.txt');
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
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
    const link = [path.join(fixture.root, 'tree', 'link')];
    const lname = await findSupport.invoke(fixture, { lname: '*.txt', paths: ['tree'] });
    expect(findSupport.lines(lname)).toEqual(link);
    const ilname = await findSupport.invoke(fixture, { ilname: 'A.TXT', paths: ['tree'] });
    expect(findSupport.lines(ilname)).toEqual(link);
    const combined = await findSupport.invoke(fixture, {
      ilname: 'A.TXT',
      lname: '*.txt',
      paths: ['tree'],
    });
    expect(findSupport.lines(combined)).toEqual(link);
    const miss = await findSupport.invoke(fixture, { ilname: '*.none', lname: '*.none', paths: ['tree'] });
    expect(findSupport.lines(miss)).toEqual([]);
    const ilnameMiss = await findSupport.invoke(fixture, { ilname: '*.none', paths: ['tree'] });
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
    await fixture.utimes('ages/old.dat', new Date(now - TEN_DAYS_MS), new Date(now - TEN_DAYS_MS));
    await fixture.utimes('ages/new.dat', new Date(now - HOUR_MS), new Date(now - HOUR_MS));
    const oldOnly = await findSupport.invoke(fixture, { mtime: '+1', name: '*.dat', paths: ['ages'] });
    expect(findSupport.lines(oldOnly)).toEqual([path.join(fixture.root, 'ages', 'old.dat')]);
    const newOnly = await findSupport.invoke(fixture, { mtime: '-1', name: '*.dat', paths: ['ages'] });
    expect(findSupport.lines(newOnly)).toEqual([path.join(fixture.root, 'ages', 'new.dat')]);
    const minutesOld = await findSupport.invoke(fixture, { mmin: '+120', name: '*.dat', paths: ['ages'] });
    expect(findSupport.lines(minutesOld)).toEqual([path.join(fixture.root, 'ages', 'old.dat')]);
    const minutesNew = await findSupport.invoke(fixture, { mmin: '-120', name: '*.dat', paths: ['ages'] });
    expect(findSupport.lines(minutesNew)).toEqual([path.join(fixture.root, 'ages', 'new.dat')]);
    const both = await findSupport.invoke(fixture, {
      mmin: '-120',
      mtime: '+1',
      name: '*.dat',
      paths: ['ages'],
    });
    expect(findSupport.lines(both)).toEqual([]);
  });
});

it('rejects invalid references and missing paths', async (): Promise<void> => {
  await findSupport.withFixture(async (fixture): Promise<void> => {
    await findSupport.seedTree(fixture);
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
