import { expect, it } from 'vitest';
import { Digits } from '@/core/support/numbers/digits.js';
import { errorSupport } from '@support/error-support.js';
import { MountpointTool } from '@/tools/filesystem/inspect/mountpoint-tool.js';
import { fixtureSupport as writeFixtureSupport } from '@support/tools/filesystem/write/fixture-support.js';

it('reports non-mount paths with exit code one', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    const result = await writeFixtureSupport.invoke(new MountpointTool(), fixture, {
      paths: ['file.txt'],
    });
    expect(writeFixtureSupport.text(result)).toBe('file.txt is not a mountpoint\n');
    expect(result.metadata).toEqual({ mountpoints: false });
    expect(result.exitCode).toBe(Digits.one);
    expect(fixture.permission.requests).toHaveLength(Digits.one);
  });
});

it('treats the filesystem root as a mountpoint', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const result = await writeFixtureSupport.invoke(new MountpointTool(), fixture, {
      paths: ['/'],
    });
    expect(writeFixtureSupport.text(result)).toBe('/ is a mountpoint\n');
    expect(result.metadata).toEqual({ mountpoints: true });
    expect(result.exitCode).toBe(Digits.zero);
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
    expect(mixed.exitCode).toBe(Digits.one);
    const quiet = await writeFixtureSupport.invoke(new MountpointTool(), fixture, {
      paths: ['file.txt'],
      quiet: true,
    });
    expect(writeFixtureSupport.text(quiet)).toBe('');
    expect(quiet.metadata).toEqual({ mountpoints: false });
    expect(quiet.exitCode).toBe(Digits.one);
  });
});

it('maps missing paths and stat failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await writeFixtureSupport.bind(fixture, new MountpointTool()).rejects({ paths: ['missing'] }, 'not-found');
  });
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await fixture.write('file.txt', 'x');
    await writeFixtureSupport.bind(fixture, new MountpointTool()).rejects({ paths: ['file.txt'] }, 'access');
  }, {
    runtimeOverrides: {
      stat: errorSupport.failingFs('EACCES', 'stat denied'),
    },
  });
});
