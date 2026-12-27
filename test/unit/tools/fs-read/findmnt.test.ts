import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { FindmntTool } from '@/tools/findmnt-tool.js';
import { FOUR } from '@/core/support/numbers/four.js';
import { THREE } from '@/core/support/numbers/three.js';
import { TWO } from '@/core/support/numbers/two.js';
import { writeFixtureSupport } from '@support/tools/fs-write/write-fixture-support.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const MOUNT_INFO = [
  '36 25 0:32 / / rw - ext4 /dev/sda1 rw',
  '37 25 0:33 / /tmp rw - tmpfs tmpfs rw',
  '38 25 0:34 / /tmp/inner rw - tmpfs tmpfs rw',
  '39 25 0:35 / /mnt/with\\040space rw - vfat /dev/sdb1 rw',
].join('\n') + '\n';

it('lists parsed mounts with header and trusted permission', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const result = await writeFixtureSupport.invoke(new FindmntTool(), fixture, {});
    const text = writeFixtureSupport.text(result);
    expect(text.startsWith('TARGET SOURCE FSTYPE OPTIONS\n')).toBe(true);
    expect(text).toContain('/mnt/with space /dev/sdb1 vfat rw\n');
    expect(result.metadata).toEqual({ mounts: FOUR });
    expect(fixture.permission.trusted).toEqual([['*']]);
  }, {
    runtimeOverrides: {
      readFile: (): Promise<string> => Promise.resolve(MOUNT_INFO),
    },
  });
});

it('filters by filesystem type and omits the header', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const tmpfs = await writeFixtureSupport.invoke(new FindmntTool(), fixture, {
      fsType: 'tmpfs',
      noHeader: true,
    });
    expect(writeFixtureSupport.text(tmpfs).trim().split('\n')).toHaveLength(TWO);
    expect(writeFixtureSupport.text(tmpfs).startsWith('TARGET')).toBe(false);
    const missing = await writeFixtureSupport.invoke(new FindmntTool(), fixture, {
      fsType: 'missing',
      noHeader: true,
    });
    expect(writeFixtureSupport.text(missing)).toBe('');
    expect(missing.metadata).toEqual({ mounts: ZERO });
  }, {
    runtimeOverrides: {
      readFile: (): Promise<string> => Promise.resolve(MOUNT_INFO),
    },
  });
});

it('filters mounts by normalized path prefixes', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const first = await writeFixtureSupport.invoke(new FindmntTool(), fixture, {
      noHeader: true,
      paths: ['/tmp'],
    });
    expect(writeFixtureSupport.text(first).trim().split('\n')).toHaveLength(THREE);
    expect(writeFixtureSupport.text(first)).toContain('/tmp/inner tmpfs tmpfs rw');
    const deeper = await writeFixtureSupport.invoke(new FindmntTool(), fixture, {
      noHeader: true,
      paths: ['/tmp/inner'],
    });
    expect(writeFixtureSupport.text(deeper)).toContain('/tmp tmpfs tmpfs rw');
    const trailing = await writeFixtureSupport.invoke(new FindmntTool(), fixture, {
      noHeader: true,
      paths: ['/tmp///'],
    });
    expect(writeFixtureSupport.text(trailing).trim().split('\n')).toHaveLength(THREE);
    const slash = await writeFixtureSupport.invoke(new FindmntTool(), fixture, {
      noHeader: true,
      paths: ['///'],
    });
    expect(writeFixtureSupport.text(slash)).toBe('/ /dev/sda1 ext4 rw\n');
  }, {
    runtimeOverrides: {
      readFile: (): Promise<string> => Promise.resolve(MOUNT_INFO),
    },
  });
});

it('accepts empty paths and maps mountinfo read failures', async (): Promise<void> => {
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    const result = await writeFixtureSupport.invoke(new FindmntTool(), fixture, { paths: [] });
    expect(result.metadata).toEqual({ mounts: FOUR });
  }, {
    runtimeOverrides: {
      readFile: (): Promise<string> => Promise.resolve(MOUNT_INFO),
    },
  });
  await writeFixtureSupport.withWriteFixture(async (fixture): Promise<void> => {
    await expect(writeFixtureSupport.invoke(new FindmntTool(), fixture, {}))
      .rejects.toMatchObject({ code: 'io' });
  }, {
    runtimeOverrides: {
      readFile: errorSupport.failingFs('EIO', 'mountinfo failed'),
    },
  });
});
