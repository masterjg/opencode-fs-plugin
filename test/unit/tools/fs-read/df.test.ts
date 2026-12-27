import { expect, it } from 'vitest';
import { DfTool } from '@/tools/df-tool.js';
import { errorSupport } from '@support/error-support.js';
import type { StatsFs } from 'node:fs';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const BLOCKS = 1000;
const BLOCK_SIZE = 1024;
const FREE_BLOCKS = 500;
const AVAILABLE_BLOCKS = 250;
const FILES = 1000;
const FREE_FILES = 250;
const FS_TYPE = 61267;

const STATFS: StatsFs = {
  bavail: AVAILABLE_BLOCKS,
  bfree: FREE_BLOCKS,
  blocks: BLOCKS,
  bsize: BLOCK_SIZE,
  ffree: FREE_FILES,
  files: FILES,
  frsize: BLOCK_SIZE,
  type: FS_TYPE,
};
const ZERO_STATS: StatsFs = {
  ...STATFS,
  bavail: ZERO,
  bfree: ZERO,
  blocks: ZERO,
  ffree: ZERO,
  files: ZERO,
};

it('reports default filesystem usage through statfs', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const result = await writeFixtureSupport.invoke(new DfTool(), fixture, {});
    expect(writeFixtureSupport.text(result)).toBe(
      'Filesystem Size Used Avail Use% Mounted on\n'
      + '. 1000 500 250 50% .\n',
    );
    expect(result.metadata).toEqual({ paths: ['.'] });
    expect(result.exitCode).toBe(ZERO);
  }, {
    runtimeOverrides: {
      statfs: (): Promise<StatsFs> => Promise.resolve(STATFS),
    },
  });
});

it('prints human sizes, types, and multiple paths', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('a.txt', 'a');
    await fixture.write('b.txt', 'b');
    const result = await writeFixtureSupport.invoke(new DfTool(), fixture, {
      human: true,
      paths: ['a.txt', 'b.txt'],
      printType: true,
    });
    const text = writeFixtureSupport.text(result);
    expect(text).toContain('Type Filesystem Size Used Avail Use% Mounted on');
    expect(text).toContain('ef53 a.txt 1000K 500K 250K 50% a.txt');
    expect(text).toContain('ef53 b.txt 1000K 500K 250K 50% b.txt');
    expect(result.metadata).toEqual({ paths: ['a.txt', 'b.txt'] });
  }, {
    runtimeOverrides: {
      statfs: (): Promise<StatsFs> => Promise.resolve(STATFS),
    },
  });
});

it('reports inode usage, types, and zero-capacity percentages', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const inodes = await writeFixtureSupport.invoke(new DfTool(), fixture, {
      inodes: true,
      printType: true,
    });
    expect(writeFixtureSupport.text(inodes)).toBe(
      'Type Filesystem Inodes IUsed IFree IUse% Mounted on\n'
      + 'ef53 . 1000 750 250 75% .\n',
    );
  }, {
    runtimeOverrides: {
      statfs: (): Promise<StatsFs> => Promise.resolve(STATFS),
    },
  });
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const space = await writeFixtureSupport.invoke(new DfTool(), fixture, {});
    expect(writeFixtureSupport.text(space)).toContain('. 0 0 0 0% .');
    const inodes = await writeFixtureSupport.invoke(new DfTool(), fixture, { inodes: true });
    expect(writeFixtureSupport.text(inodes)).toContain('. 0 0 0 0% .');
  }, {
    runtimeOverrides: {
      statfs: (): Promise<StatsFs> => Promise.resolve(ZERO_STATS),
    },
  });
});

it('prints only the header for an empty path list', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const result = await writeFixtureSupport.invoke(new DfTool(), fixture, { paths: [] });
    expect(writeFixtureSupport.text(result)).toBe('Filesystem Size Used Avail Use% Mounted on\n');
    expect(result.metadata).toEqual({ paths: [] });
  });
});

it('maps missing paths and statfs failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await expect(writeFixtureSupport.invoke(new DfTool(), fixture, { paths: ['missing'] }))
      .rejects.toMatchObject({ code: 'not-found' });
  });
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await expect(writeFixtureSupport.invoke(new DfTool(), fixture, { paths: ['.'] }))
      .rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: {
      statfs: errorSupport.failingFs('EACCES', 'statfs denied'),
    },
  });
});
