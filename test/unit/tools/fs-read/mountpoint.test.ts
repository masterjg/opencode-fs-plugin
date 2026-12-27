import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { MountpointTool } from '@/tools/mountpoint-tool.js';
import { ONE } from '@/core/support/numbers/one.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';
import { ZERO } from '@/core/support/numbers/zero.js';

it('reports non-mount paths with exit code one', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    const result = await writeFixtureSupport.invoke(new MountpointTool(), fixture, {
      paths: ['file.txt'],
    });
    expect(writeFixtureSupport.text(result)).toBe('file.txt is not a mountpoint\n');
    expect(result.metadata).toEqual({ mountpoints: false });
    expect(result.exitCode).toBe(ONE);
    expect(fixture.permission.requests).toHaveLength(ONE);
  });
});

it('treats the filesystem root as a mountpoint', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const result = await writeFixtureSupport.invoke(new MountpointTool(), fixture, {
      paths: ['/'],
    });
    expect(writeFixtureSupport.text(result)).toBe('/ is a mountpoint\n');
    expect(result.metadata).toEqual({ mountpoints: true });
    expect(result.exitCode).toBe(ZERO);
  });
});

it('detects mounted filesystems whose device differs from the parent', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const result = await writeFixtureSupport.invoke(new MountpointTool(), fixture, {
      paths: ['/proc'],
    });
    expect(writeFixtureSupport.text(result)).toBe('/proc is a mountpoint\n');
    expect(result.metadata).toEqual({ mountpoints: true });
  });
});

it('reports multiple paths and honors quiet mode', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    const mixed = await writeFixtureSupport.invoke(new MountpointTool(), fixture, {
      paths: ['/', 'file.txt'],
    });
    expect(writeFixtureSupport.text(mixed)).toBe(
      '/ is a mountpoint\n'
      + 'file.txt is not a mountpoint\n',
    );
    expect(mixed.metadata).toEqual({ mountpoints: false });
    expect(mixed.exitCode).toBe(ONE);
    const quiet = await writeFixtureSupport.invoke(new MountpointTool(), fixture, {
      paths: ['file.txt'],
      quiet: true,
    });
    expect(writeFixtureSupport.text(quiet)).toBe('');
    expect(quiet.metadata).toEqual({ mountpoints: false });
    expect(quiet.exitCode).toBe(ONE);
  });
});

it('maps missing paths and stat failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await expect(writeFixtureSupport.invoke(new MountpointTool(), fixture, { paths: ['missing'] }))
      .rejects.toMatchObject({ code: 'not-found' });
  });
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    await expect(writeFixtureSupport.invoke(new MountpointTool(), fixture, { paths: ['file.txt'] }))
      .rejects.toMatchObject({ code: 'access' });
  }, {
    runtimeOverrides: {
      stat: errorSupport.failingFs('EACCES', 'stat denied'),
    },
  });
});
