import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { TruncateTool } from '@/tools/truncate-tool.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';

const TWO_BYTES = 2;
const THREE_BYTES = 3;
const FIVE_BYTES = 5;
const NINE_BYTES = 9;

it('truncates absolute sizes and reports changed paths', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('data.txt', '0123456789');
    const absolute = await writeFixtureSupport.invoke(new TruncateTool(), fixture, {
      paths: ['data.txt'],
      size: '4',
    });
    expect(absolute.metadata).toEqual({ changed: ['data.txt'] });
    expect(await fixture.read('data.txt')).toBe('0123');
  });
});

it('supports relative sizes and reference sizes', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('data.txt', '0123456789');
    await fixture.write('ref.txt', '123');
    await writeFixtureSupport.invoke(new TruncateTool(), fixture, {
      paths: ['data.txt'],
      size: '6',
    });
    await writeFixtureSupport.invoke(new TruncateTool(), fixture, {
      paths: ['data.txt'],
      size: '+3',
    });
    expect((await fixture.stat('data.txt')).size).toBe(NINE_BYTES);
    await writeFixtureSupport.invoke(new TruncateTool(), fixture, {
      paths: ['data.txt'],
      size: '-4',
    });
    expect((await fixture.stat('data.txt')).size).toBe(FIVE_BYTES);
    const referenced = await writeFixtureSupport.invoke(new TruncateTool(), fixture, {
      paths: ['data.txt'],
      reference: 'ref.txt',
    });
    expect(referenced.metadata).toEqual({ changed: ['data.txt'] });
    expect((await fixture.stat('data.txt')).size).toBe(THREE_BYTES);
  });
});

it('creates missing files and skips them under noCreate', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const created = await writeFixtureSupport.invoke(new TruncateTool(), fixture, {
      paths: ['created.txt'],
      size: '2',
    });
    expect(created.metadata).toEqual({ changed: ['created.txt'] });
    expect((await fixture.stat('created.txt')).size).toBe(TWO_BYTES);
    const skipped = await writeFixtureSupport.invoke(new TruncateTool(), fixture, {
      noCreate: true,
      paths: ['missing.txt'],
      size: '1',
    });
    expect(skipped.metadata).toEqual({ changed: [] });
  });
});

it('rejects negative sizes and missing size or reference', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('data.txt', 'ab');
    await expect(writeFixtureSupport.invoke(new TruncateTool(), fixture, {
      paths: ['data.txt'],
      size: '-100',
    })).rejects.toMatchObject({ code: 'invalid' });
    await expect(writeFixtureSupport.invoke(new TruncateTool(), fixture, {
      paths: ['data.txt'],
    })).rejects.toMatchObject({ code: 'invalid' });
  });
});

it('truncates without dereference and rejects directory targets', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('data.txt', '01020304');
    await expect(writeFixtureSupport.invoke(new TruncateTool(), fixture, {
      noDereference: true,
      paths: ['data.txt'],
      size: '2',
    })).resolves.toMatchObject({ metadata: { changed: ['data.txt'] } });
    expect((await fixture.lstat('data.txt')).size).toBe(TWO_BYTES);
    await fixture.mkdir('dir');
    await expect(writeFixtureSupport.invoke(new TruncateTool(), fixture, {
      paths: ['dir'],
      size: '1',
    })).rejects.toMatchObject({ code: 'not-file' });
  });
});

it('maps open failures under noDereference', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('data.txt', '0123');
    await expect(writeFixtureSupport.invoke(new TruncateTool(), fixture, {
      noDereference: true,
      paths: ['data.txt'],
      size: '2',
    })).rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: {
      open: errorSupport.failingFs('EACCES', 'open denied'),
    },
  });
});
