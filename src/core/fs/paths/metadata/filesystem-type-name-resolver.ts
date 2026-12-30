import { NumberRadices } from '@/core/number-radices.js';

const FS_EXT4 = 0xef53;

const FS_XFS = 0x58465342;

const FS_BTRFS = 0x9123683e;

const FS_NFS = 0x6969;

const FS_CIFS = 0xff534d42;

const FS_SMB2 = 0xfe534d42;

const FS_TMPFS = 0x01021994;

const FS_OVERLAY = 0x794c7630;

const FS_FUSE = 0x65735546;

const FS_PROC = 0x9fa0;

const FS_SYSFS = 0x62656572;

const FS_DEVTMPFS = 0x1cd1;

const FS_9P = 0x01021997;

const FS_RAMFS = 0x858458f6;

const FS_SQUASHFS = 0x73717368;

const FS_ZFS = 0x2fc12fc1;

const FS_VFAT = 0x4d44;

const FS_EXFAT = 0x2011bab0;

const FILESYSTEM_TYPES: ReadonlyMap<number, string> = new Map<number, string>([
  [FS_EXT4, 'ext4'],
  [FS_XFS, 'xfs'],
  [FS_BTRFS, 'btrfs'],
  [FS_NFS, 'nfs'],
  [FS_CIFS, 'cifs'],
  [FS_SMB2, 'smb2'],
  [FS_TMPFS, 'tmpfs'],
  [FS_OVERLAY, 'overlay'],
  [FS_FUSE, 'fuse'],
  [FS_PROC, 'proc'],
  [FS_SYSFS, 'sysfs'],
  [FS_DEVTMPFS, 'devtmpfs'],
  [FS_9P, '9p'],
  [FS_RAMFS, 'ramfs'],
  [FS_SQUASHFS, 'squashfs'],
  [FS_ZFS, 'zfs'],
  [FS_VFAT, 'vfat'],
  [FS_EXFAT, 'exfat'],
]);

/**
 * Resolves Linux filesystem magic numbers to mount type names or hex.
 */
export class FilesystemTypeNameResolver {
  private readonly hexadecimalRadix: number = NumberRadices.hexadecimal;

  private readonly names: ReadonlyMap<number, string> = FILESYSTEM_TYPES;

  /**
   * Returns the type name for a statfs magic value, falling back to hex.
   *
   * @param type The type input.
   * @returns The resulting value.
   */
  public resolve(type: number | bigint): string {
    const value: number = typeof type === 'bigint' ? Number(type) : type;
    return this.names.get(value) ?? `0x${value.toString(this.hexadecimalRadix)}`;
  }
}
