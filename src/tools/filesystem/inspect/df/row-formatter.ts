import { CollectionSizes } from '@/core/support/collection-sizes.js';
import type { Input as DfInput } from '@/tools/filesystem/inspect/df/input.js';
import type { SizeFormatter as DfSizeFormatter } from '@/tools/filesystem/inspect/df/size-formatter.js';
import { FilesystemTypeNameResolver } from '@/core/fs/paths/metadata/filesystem-type-name-resolver.js';
import type { MountInfo } from '@/core/fs/mountinfo/mount-info.js';
import { NO_VALUE } from '@/core/support/no-value.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { StatsFs } from 'node:fs';

const PERCENT_RATIO_SCALE = 100;

/** Formats df headers and inode or space usage rows. */
export class RowFormatter {
  private readonly percentRatioScale: number = PERCENT_RATIO_SCALE;

  private readonly sizeFormatter: Ro<DfSizeFormatter>;

  private readonly typeNames: FilesystemTypeNameResolver = new FilesystemTypeNameResolver();

  /** Creates a formatter with the shared size formatter. */
  public constructor(sizeFormatter: Ro<DfSizeFormatter>) {
    this.sizeFormatter = sizeFormatter;
  }

  /** Formats the df header row for the requested columns. */
  public static header(input: Ro<DfInput>): string {
    const typeColumn: string = input.printType ?? false ? ' Type' : '';
    if (input.inodes ?? false) {
      return `Filesystem${typeColumn} Inodes IUsed IFree IUse% Mounted on`;
    }
    return `Filesystem${typeColumn} Size Used Avail Use% Mounted on`;
  }

  /** Builds the leading filesystem and optional type columns. */
  private static columns(filesystem: string, typeName: string | undefined): string[] {
    return typeof typeName === 'undefined' ? [filesystem] : [filesystem, typeName];
  }

  /** Resolves the displayed filesystem source or requested path. */
  private static filesystem(requested: string, mount?: Ro<MountInfo>): string {
    return mount?.source ?? requested;
  }

  /** Resolves the displayed mount point or requested path. */
  private static mountPoint(requested: string, mount?: Ro<MountInfo>): string {
    return mount?.target ?? requested;
  }

  /** Formats one df inode or space row. */
  public row(
    requested: string,
    stats: Ro<StatsFs>,
    input: Ro<DfInput>,
    mount?: Ro<MountInfo>,
  ): string {
    const columns: string[] = RowFormatter.columns(
      RowFormatter.filesystem(requested, mount),
      this.typeName(
        stats,
        input,
        mount,
      ),
    );
    const mountPoint: string = RowFormatter.mountPoint(requested, mount);
    if (input.inodes ?? false) {
      return this.inodeRow(
        columns,
        mountPoint,
        stats,
      );
    }
    return this.spaceRow(
      columns,
      mountPoint,
      stats,
      input.human ?? false,
    );
  }

  /** Formats an inode usage row. */
  private inodeRow(
    columns: readonly string[],
    mountPoint: string,
    stats: Ro<StatsFs>,
  ): string {
    const used: number = stats.files - stats.ffree;
    const percent: number = this.percent(used, stats.files);
    return [
      ...columns,
      String(stats.files),
      String(used),
      String(stats.ffree),
      `${String(percent)}%`,
      mountPoint,
    ].join(' ');
  }

  /** Computes a rounded-up usage percentage, or zero for empty capacity. */
  private percent(used: number, total: number): number {
    if (total === CollectionSizes.empty) {
      return CollectionSizes.empty;
    }
    const ratio: number = used / total;
    return Math.ceil(ratio * this.percentRatioScale);
  }

  /** Formats a space usage row. */
  private spaceRow(
    columns: readonly string[],
    mountPoint: string,
    stats: Ro<StatsFs>,
    human: boolean,
  ): string {
    const total: number = stats.blocks * stats.bsize;
    const free: number = stats.bfree * stats.bsize;
    const available: number = stats.bavail * stats.bsize;
    const used: number = total - free;
    const percent: number = this.percent(used, total);
    return [
      ...columns,
      this.sizeFormatter.format(total, human),
      this.sizeFormatter.format(used, human),
      this.sizeFormatter.format(available, human),
      `${String(percent)}%`,
      mountPoint,
    ].join(' ');
  }

  /** Resolves the printed filesystem type when the type column is enabled. */
  private typeName(
    stats: Ro<StatsFs>,
    input: Ro<DfInput>,
    mount?: Ro<MountInfo>,
  ): string | undefined {
    if (!(input.printType ?? false)) {
      return NO_VALUE;
    }
    return mount?.fsType ?? this.typeNames.resolve(stats.type);
  }
}
