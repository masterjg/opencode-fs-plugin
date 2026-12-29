import { expect, it } from 'vitest';
import { Digits } from '@/core/support/numbers/digits.js';
import { errorSupport } from '@support/error-support.js';
import { TouchTool } from '@/tools/filesystem/create/touch-tool.js';
import { fixtureSupport as writeFixtureSupport } from '@support/tools/filesystem/write/fixture-support.js';

const HUNDRED_SECONDS_MS = 100_000;
const TWO_HUNDRED_SECONDS_MS = 200_000;
const THREE_HUNDRED_SECONDS = 300;
const YEAR_1999 = 1999;
const YEAR_2020 = 2020;
const YEAR_2024 = 2024;

it('creates files and updates times from dates and now', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const created = await writeFixtureSupport.invoke(
      new TouchTool(),
      fixture,
      { paths: ['fresh.txt'] },
    );
    expect(created.metadata).toEqual({ changed: ['fresh.txt'] });
    expect(await fixture.exists('fresh.txt')).toBe(true);
    const date = await writeFixtureSupport.invoke(new TouchTool(), fixture, {
      date: '@100',
      paths: ['fresh.txt'],
    });
    expect(date.metadata).toEqual({ changed: ['fresh.txt'] });
    expect((await fixture.stat('fresh.txt')).mtimeMs).toBe(HUNDRED_SECONDS_MS);
  });
});

it('updates access-only dates and GNU timestamps', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('fresh.txt', 'x');
    const iso = await writeFixtureSupport.invoke(new TouchTool(), fixture, {
      accessOnly: true,
      date: '2020-01-02T03:04:05Z',
      paths: ['fresh.txt'],
    });
    expect(iso.metadata).toEqual({ changed: ['fresh.txt'] });
    const stamp = await writeFixtureSupport.invoke(new TouchTool(), fixture, {
      paths: ['fresh.txt'],
      timestamp: '2401020304.30',
    });
    expect(stamp.metadata).toEqual({ changed: ['fresh.txt'] });
    expect((await fixture.stat('fresh.txt')).mtime.getFullYear()).toBe(YEAR_2024);
  });
});

it('copies reference file times', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('fresh.txt', 'x');
    await fixture.write('ref.txt', 'reference');
    const referenced = await writeFixtureSupport.invoke(new TouchTool(), fixture, {
      paths: ['fresh.txt'],
      reference: 'ref.txt',
    });
    expect(referenced.metadata).toEqual({ changed: ['fresh.txt'] });
  });
});

it('parses all GNU timestamp year spellings and modify-only mode', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('data.txt', 'x');
    await writeFixtureSupport.invoke(new TouchTool(), fixture, {
      paths: ['data.txt'],
      timestamp: '9901020304',
    });
    expect((await fixture.stat('data.txt')).mtime.getFullYear()).toBe(YEAR_1999);
    await writeFixtureSupport.invoke(new TouchTool(), fixture, {
      paths: ['data.txt'],
      timestamp: '2001020304',
    });
    expect((await fixture.stat('data.txt')).mtime.getFullYear()).toBe(YEAR_2020);
    await writeFixtureSupport.invoke(new TouchTool(), fixture, {
      paths: ['data.txt'],
      timestamp: '01020304',
    });
    expect((await fixture.stat('data.txt')).mtime.getMonth()).toBe(Digits.zero);
    await writeFixtureSupport.invoke(new TouchTool(), fixture, {
      modifyOnly: true,
      paths: ['data.txt'],
      timestamp: '202401020304',
    });
    expect((await fixture.stat('data.txt')).mtime.getFullYear()).toBe(YEAR_2024);
  });
});

it('skips missing files under noCreate', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const skipped = await writeFixtureSupport.invoke(new TouchTool(), fixture, {
      noCreate: true,
      paths: ['missing.txt'],
    });
    expect(skipped.metadata).toEqual({ changed: [] });
  });
});

it('updates symlinks without dereference', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('data.txt', 'data');
    await fixture.link('link', 'data.txt');
    const result = await writeFixtureSupport.invoke(new TouchTool(), fixture, {
      date: '@200',
      noDereference: true,
      paths: ['link'],
    });
    expect(result.metadata).toEqual({ changed: ['link'] });
    expect((await fixture.lstat('link')).mtimeMs).toBe(TWO_HUNDRED_SECONDS_MS);
  });
});

it('accepts directories and rejects invalid dates and timestamps', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.mkdir('dir');
    await writeFixtureSupport.bind(fixture, new TouchTool()).rejects({
      date: '@bad',
      paths: ['dir'],
    }, 'invalid');
    await writeFixtureSupport.bind(fixture, new TouchTool()).rejects({
      paths: ['dir'],
      timestamp: 'not-a-timestamp',
    }, 'invalid');
    await writeFixtureSupport.bind(fixture, new TouchTool()).rejects({
      date: 'not-a-date',
      paths: ['dir'],
    }, 'invalid');
    const touchDir = await writeFixtureSupport.invoke(new TouchTool(), fixture, {
      date: `@${String(THREE_HUNDRED_SECONDS)}`,
      paths: ['dir'],
    });
    expect(touchDir.metadata).toEqual({ changed: ['dir'] });
  });
});

it.each([
  '999999999999',
  '202613011200',
  '202601321200',
  '202601012500',
  '202601011260',
  '202602301200',
])('rejects out-of-range GNU timestamp %s', async (timestamp: string): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('data.txt', 'x');
    await writeFixtureSupport.bind(fixture, new TouchTool()).rejects({
      paths: ['data.txt'],
      timestamp,
    }, 'invalid');
  });
});

it('maps utimes failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('data.txt', 'x');
    await writeFixtureSupport.bind(fixture, new TouchTool()).rejects({ paths: ['data.txt'] }, 'access');
  }, {
    runtimeOverrides: { utimes: errorSupport.failingFs('EACCES', 'utimes denied') },
  });
});

it('maps lutimes failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('data.txt', 'x');
    await fixture.link('link', 'data.txt');
    await writeFixtureSupport.bind(fixture, new TouchTool()).rejects({
      noDereference: true,
      paths: ['link'],
    }, 'access');
  }, {
    runtimeOverrides: { lutimes: errorSupport.failingFs('EACCES', 'lutimes denied') },
  });
});

it('maps reference lookup failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await writeFixtureSupport.bind(fixture, new TouchTool()).rejects({
      paths: ['missing'],
      reference: 'also-missing',
    }, 'not-found');
  });
});
