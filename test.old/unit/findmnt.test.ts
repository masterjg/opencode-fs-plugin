import { expect, test } from 'vitest';
import { parseMount } from '../../src/tools/findmnt.js';

type Mount = ReturnType<typeof parseMount>;

const MOUNT_LINE: string = '36 25 0:32 / /mnt/data rw,relatime shared:1 - ext4 /dev/sda1 rw';

test('mountinfo parser extracts target, source, type and options', (): void => {
  const mount: Mount = parseMount(MOUNT_LINE);
  expect(mount).toEqual({
    ...{ fsType: 'ext4', options: 'rw,relatime' },
    ...{ source: '/dev/sda1', target: '/mnt/data' },
  });
});

test('mountinfo parser decodes octal escapes in paths', (): void => {
  const mount: Mount = parseMount('36 25 0:32 / /mnt/with\\040space\\011tab rw - tmpfs tmpfs rw');
  expect(mount.target).toBe('/mnt/with space\ttab');
});
