import type { Stats, StatsFs } from 'node:fs';
import type { FileTypeNameResolver } from '@/core/fs/paths/file-type-name-resolver.js';
import type { FileTypeStats } from '@/core/fs/paths/file-type-stats.js';
import type { FindMatchType } from './find-match-type.js';
import type { FindPatterns } from './find-patterns.js';
import type { FindTypeMatching } from './find-type-matching.js';
import { NodeStatTypeNameResolver } from '@/core/fs/paths/node-stat-type-name-resolver.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { SIXTEEN } from '@/core/support/numbers/sixteen.js';

const DEFAULT_TYPE_CHAR = 'f';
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

const TYPE_CHARS: ReadonlyMap<string, string> = new Map<string, string>([
  ['directory', 'd'],
  ['fifo', 'p'],
  ['socket', 's'],
  ['symbolic link', 'l'],
]);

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

/** Matches entry and filesystem types and resolves `statfs` type names. */
export class MatchFindType implements FindTypeMatching {
  private readonly defaultTypeChar: string = DEFAULT_TYPE_CHAR;

  private readonly filesystemTypes: ReadonlyMap<number, string> = FILESYSTEM_TYPES;

  private readonly runtime: Ro<Runtime>;

  private readonly sixteen: number = SIXTEEN;

  private readonly typeNames: Ro<FileTypeNameResolver> = new NodeStatTypeNameResolver();

  /** Creates a type matcher using the supplied runtime. */
  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

  /** Resolves a cached filesystem type name for one device. */
  public async filesystemType(
    full: string,
    cache: Ro<Map<string, string>>,
    device: number,
  ): Promise<string> {
    const key: string = String(device);
    const cached: string | undefined = cache.get(key);
    if (typeof cached !== 'undefined') {
      return cached;
    }
    const name: string = await this.resolveFilesystemType(full);
    cache.set(key, name);
    return name;
  }

  /** Matches an optional `-type` entry kind. */
  public matches(stats: Ro<FileTypeStats>, expected: FindMatchType | undefined): boolean {
    return typeof expected === 'undefined' || this.typeOf(stats) === expected;
  }

  /** Matches an optional `-fstype` name. */
  public async matchesFilesystem(
    full: string,
    stats: Ro<Stats>,
    patterns: Ro<FindPatterns>,
  ): Promise<boolean> {
    const expected: string | undefined = patterns.fstype;
    if (typeof expected === 'undefined') {
      return true;
    }
    const type: string = await this.filesystemType(
      full,
      patterns.fstypeCache,
      stats.dev,
    );
    return type === expected;
  }

  /** Returns the GNU `%y` type character for an entry. */
  public typeOf(stats: Ro<FileTypeStats>): string {
    return TYPE_CHARS.get(this.typeNames.resolve(stats)) ?? this.defaultTypeChar;
  }

  /** Reads `statfs` and maps known magic values or falls back to hex. */
  private async resolveFilesystemType(full: string): Promise<string> {
    try {
      const fsStats: StatsFs = await this.runtime.fs.statfs(full);
      return this.filesystemTypes.get(fsStats.type) ?? `0x${fsStats.type.toString(this.sixteen)}`;
    } catch {
      return 'unknown';
    }
  }
}
