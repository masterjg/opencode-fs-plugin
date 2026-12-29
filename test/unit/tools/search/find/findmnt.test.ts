import { expect, it } from 'vitest';
import { errorSupport } from '@support/error-support.js';
import { findmntSupport } from '@support/tools/search/findmnt-support.js';
import { FOUR } from '@/core/support/numbers/digits/four.js';
import { THREE } from '@/core/support/numbers/digits/three.js';
import { TWO } from '@/core/support/numbers/digits/two.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

it('lists parsed mounts with header and trusted permission', async (): Promise<void> => {
  await findmntSupport.withFixture(async (fixture): Promise<void> => {
    const result = await fixture.invoke({});
    const output = fixture.text(result);
    expect(output.startsWith('TARGET SOURCE FSTYPE OPTIONS\n')).toBe(true);
    expect(output).toContain('/mnt/with space /dev/sdb1 vfat rw\n');
    expect(result.metadata).toEqual({ mounts: FOUR });
    expect(fixture.permission.trusted).toEqual([['*']]);
  });
});

it('filters by filesystem type and omits the header', async (): Promise<void> => {
  await findmntSupport.withFixture(async (fixture): Promise<void> => {
    const tmpfs = await fixture.invoke({ fsType: 'tmpfs', noHeader: true });
    expect(fixture.text(tmpfs).trim()
      .split('\n')).toHaveLength(TWO);
    expect(fixture.text(tmpfs).startsWith('TARGET')).toBe(false);
    const missing = await fixture.invoke({ fsType: 'missing', noHeader: true });
    expect(fixture.text(missing)).toBe('');
    expect(missing.metadata).toEqual({ mounts: ZERO });
  });
});

it('filters mounts by normalized path prefixes', async (): Promise<void> => {
  await findmntSupport.withFixture(async (fixture): Promise<void> => {
    const first = await fixture.invoke({ noHeader: true, paths: ['/tmp'] });
    expect(fixture.text(first).trim()
      .split('\n')).toHaveLength(THREE);
    expect(fixture.text(first)).toContain('/tmp/inner tmpfs tmpfs rw');
    const deeper = await fixture.invoke({ noHeader: true, paths: ['/tmp/inner'] });
    expect(fixture.text(deeper)).toContain('/tmp tmpfs tmpfs rw');
    const trailing = await fixture.invoke({ noHeader: true, paths: ['/tmp///'] });
    expect(fixture.text(trailing).trim()
      .split('\n')).toHaveLength(THREE);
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
    expect((await fixture.invoke({ paths: [] })).metadata).toEqual({ mounts: FOUR });
  });
  await findmntSupport.withFixture(async (fixture): Promise<void> => {
    await expect(fixture.invoke({})).rejects.toMatchObject({ code: 'io' });
  }, { readFile: errorSupport.failingFs('EIO', 'mountinfo failed') });
});
