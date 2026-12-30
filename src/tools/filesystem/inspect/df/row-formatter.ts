import type { Input as DfInput } from '@/tools/filesystem/inspect/df/input.js';
import type { SizeFormatter as DfSizeFormatter } from '@/tools/filesystem/inspect/df/size-formatter.js';
import { FilesystemTypeNameResolver } from '@/core/fs/paths/metadata/filesystem-type-name-resolver.js';
import type { MountInfo } from '@/core/fs/mountinfo/mount-info.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { StatsFs } from 'node:fs';
import { UsageRowFormatter } from '@/tools/filesystem/inspect/df/usage-row-formatter.js';

/**
 * Formats df headers and inode or space usage rows.
 */
export class RowFormatter {
  private readonly typeNames: FilesystemTypeNameResolver = new FilesystemTypeNameResolver();

  private readonly usage: UsageRowFormatter;

  /**
   * Creates a formatter with the shared size formatter.
   *
   * @param sizeFormatter The size formatter input.
   */
  public constructor(sizeFormatter: Ro<DfSizeFormatter>) {
    this.usage = new UsageRowFormatter(sizeFormatter);
  }

  /**
   * Formats the df header row for the requested columns.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  public static header(input: Ro<DfInput>): string {
    const typeColumn: string = input.printType ?? false ? ' Type' : '';
    if (input.inodes ?? false) {
      return `Filesystem${typeColumn} Inodes IUsed IFree IUse% Mounted on`;
    }
    return `Filesystem${typeColumn} Size Used Avail Use% Mounted on`;
  }

  /**
   * Builds the leading filesystem and optional type columns.
   *
   * @param filesystem The filesystem input.
   * @param typeName The type name input.
   * @returns The resulting value.
   */
  private static columns(filesystem: string, typeName: string | undefined): string[] {
    return typeof typeName === 'undefined' ? [filesystem] : [filesystem, typeName];
  }

  /**
   * Resolves the displayed filesystem source or requested path.
   *
   * @param requested The requested input.
   * @param mount The mount input.
   * @returns The resulting value.
   */
  private static filesystem(requested: string, mount?: Ro<MountInfo>): string {
    return mount?.source ?? requested;
  }

  /**
   * Resolves the displayed mount point or requested path.
   *
   * @param requested The requested input.
   * @param mount The mount input.
   * @returns The resulting value.
   */
  private static mountPoint(requested: string, mount?: Ro<MountInfo>): string {
    return mount?.target ?? requested;
  }

  /**
   * Formats one df inode or space row.
   *
   * @param requested The requested input.
   * @param stats The stats input.
   * @param input The input argument.
   * @param mount The mount input.
   * @returns The resulting value.
   */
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
      return this.usage.inodeRow(
        columns,
        mountPoint,
        stats,
      );
    }
    return this.usage.spaceRow(
      columns,
      mountPoint,
      stats,
      input.human ?? false,
    );
  }

  /**
   * Resolves the printed filesystem type when the type column is enabled.
   *
   * @param stats The stats input.
   * @param input The input argument.
   * @param mount The mount input.
   * @returns The resulting value.
   */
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
