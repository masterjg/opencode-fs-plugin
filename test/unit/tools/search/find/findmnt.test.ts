import { expect, it } from 'vitest';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { errorSupport } from '@support/error-support.js';
import { findmntSupport } from '@support/tools/search/findmnt-support.js';

const MOUNT_COUNT = 4;

const TMPFS_MOUNT_COUNT = 2;

const PREFIX_MATCHED_MOUNT_COUNT = 3;

it('lists parsed mounts with header and trusted permission', async (): Promise<void> => {
  await findmntSupport.withFixture(async (fixture): Promise<void> => {
    const result = await fixture.invoke({});
    const output = fixture.text(result);
    expect(output.startsWith('TARGET SOURCE FSTYPE OPTIONS\n')).toBe(true);
    expect(output).toContain('/mnt/with space /dev/sdb1 vfat rw\n');
    expect(result.metadata).toEqual({ mounts: MOUNT_COUNT });
    expect(fixture.permission.trusted).toEqual([['*']]);
  });
});

it('filters by filesystem type and omits the header', async (): Promise<void> => {
  await findmntSupport.withFixture(async (fixture): Promise<void> => {
    const tmpfs = await fixture.invoke({ fsType: 'tmpfs', noHeader: true });
    expect(fixture.text(tmpfs).trim()
      .split('\n')).toHaveLength(TMPFS_MOUNT_COUNT);
    expect(fixture.text(tmpfs).startsWith('TARGET')).toBe(false);
    const missing = await fixture.invoke({ fsType: 'missing', noHeader: true });
    expect(fixture.text(missing)).toBe('');
    expect(missing.metadata).toEqual({ mounts: CollectionSizes.empty });
  });
});

it('filters mounts by normalized path prefixes', async (): Promise<void> => {
  await findmntSupport.withFixture(async (fixture): Promise<void> => {
    const first = await fixture.invoke({ noHeader: true, paths: ['/tmp'] });
    expect(fixture.text(first).trim()
      .split('\n')).toHaveLength(PREFIX_MATCHED_MOUNT_COUNT);
    expect(fixture.text(first)).toContain('/tmp/inner tmpfs tmpfs rw');
    const deeper = await fixture.invoke({ noHeader: true, paths: ['/tmp/inner'] });
    expect(fixture.text(deeper)).toContain('/tmp tmpfs tmpfs rw');
    const trailing = await fixture.invoke({ noHeader: true, paths: ['/tmp///'] });
    expect(fixture.text(trailing).trim()
      .split('\n')).toHaveLength(PREFIX_MATCHED_MOUNT_COUNT);
  });
});

it('resolves relative path prefixes against the sandbox', async (): Promise<void> => {
  await findmntSupport.withFixture(async (fixture): Promise<void> => {
    const result = await fixture.invoke({ noHeader: true, paths: ['fx'] });
    const output = fixture.text(result);
    expect(output).toContain('/tmp tmpfs tmpfs rw');
    expect(output).not.toContain('/mnt/with space');
  });
});

it('normalizes root-like path prefixes', async (): Promise<void> => {
  await findmntSupport.withFixture(async (fixture): Promise<void> => {
    const slash = await fixture.invoke({ noHeader: true, paths: ['///'] });
    expect(fixture.text(slash)).toBe('/ /dev/sda1 ext4 rw\n');
  });
});

it('accepts empty paths and maps mountinfo read failures', async (): Promise<void> => {
  await findmntSupport.withFixture(async (fixture): Promise<void> => {
    expect((await fixture.invoke({ paths: [] })).metadata).toEqual({ mounts: MOUNT_COUNT });
  });
  await findmntSupport.withFixture(async (fixture): Promise<void> => {
    await expect(fixture.invoke({})).rejects.toMatchObject({ code: 'io' });
  }, { readFile: errorSupport.failingFs('EIO', 'mountinfo failed') });
});
