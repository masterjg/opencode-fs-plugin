import type { Stats, StatsFs } from 'node:fs';
import { FilesystemTypeNameResolver } from '@/core/fs/paths/metadata/filesystem-type-name-resolver.js';
import type { FileTypeStats } from '@/core/fs/paths/metadata/file-type-stats.js';
import type { MatchType as FindMatchType } from '@/tools/search/find/match-type.js';
import type { Patterns as FindPatterns } from '@/tools/search/find/patterns.js';
import { NodeStatTypeNameResolver } from '@/core/fs/paths/metadata/node-stat-type-name-resolver.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';

const DEFAULT_TYPE_CHAR = 'f';

const TYPE_CHARS: ReadonlyMap<string, string> = new Map<string, string>([
  ['directory', 'd'],
  ['fifo', 'p'],
  ['socket', 's'],
  ['symbolic link', 'l'],
]);

/**
 * Matches entry and filesystem types and resolves `statfs` type names.
 */
export class FindType {
  private readonly cache: Map<number, string> = new Map<number, string>();

  private readonly defaultTypeChar: string = DEFAULT_TYPE_CHAR;

  private readonly filesystemTypes: FilesystemTypeNameResolver = new FilesystemTypeNameResolver();

  private readonly runtime: Ro<Runtime>;

  private readonly typeNames: NodeStatTypeNameResolver = new NodeStatTypeNameResolver();

  /**
   * Creates a type matcher using the supplied runtime.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    this.runtime = runtime;
  }

  /**
   * Resolves a cached filesystem type name for one device.
   *
   * @param full The full input.
   * @param device The device input.
   * @returns The resulting value.
   */
  public async filesystemType(full: string, device: number): Promise<string> {
    const cached: string | undefined = this.cache.get(device);
    if (typeof cached !== 'undefined') {
      return cached;
    }
    const name: string = await this.resolveFilesystemType(full);
    this.cache.set(device, name);
    return name;
  }

  /**
   * Matches an optional `-type` entry kind.
   *
   * @param stats The stats input.
   * @param expected The expected input.
   * @returns The resulting value.
   */
  public matches(stats: Ro<FileTypeStats>, expected: FindMatchType | undefined): boolean {
    return typeof expected === 'undefined' || this.typeOf(stats) === expected;
  }

  /**
   * Matches an optional `-fstype` name.
   *
   * @param full The full input.
   * @param stats The stats input.
   * @param patterns The patterns input.
   * @returns The resulting value.
   */
  public async matchesFilesystem(
    full: string,
    stats: Ro<Stats>,
    patterns: Ro<FindPatterns>,
  ): Promise<boolean> {
    const expected: string | undefined = patterns.fstype;
    if (typeof expected === 'undefined') {
      return true;
    }
    const type: string = await this.filesystemType(full, stats.dev);
    return type === expected;
  }

  /**
   * Returns the GNU `%y` type character for an entry.
   *
   * @param stats The stats input.
   * @returns The resulting value.
   */
  public typeOf(stats: Ro<FileTypeStats>): string {
    return TYPE_CHARS.get(this.typeNames.resolve(stats)) ?? this.defaultTypeChar;
  }

  /**
   * Reads `statfs` and maps known magic values or falls back to hex.
   *
   * @param full The full input.
   * @returns The resulting value.
   */
  private async resolveFilesystemType(full: string): Promise<string> {
    try {
      const fsStats: StatsFs = await this.runtime.fs.statfs(full);
      return this.filesystemTypes.resolve(fsStats.type);
    } catch {
      return 'unknown';
    }
  }
}
