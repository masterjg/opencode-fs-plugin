import { BirthTimeMarkers } from '@/tools/filesystem/inspect/stat/birth-time-markers.js';
import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import type { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import type { NodeStatTypeNameResolver } from '@/core/fs/paths/metadata/node-stat-type-name-resolver.js';
import { NumberRadices } from '@/core/number-radices.js';
import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { FileStats as StatFileStats } from '@/tools/filesystem/inspect/stat/file-stats.js';
import type { StatModeStringFormatter } from '@/core/fs/paths/metadata/stat-mode-string-formatter.js';
import type { View as StatView } from '@/tools/filesystem/inspect/stat/view.js';
import { TimeUnits } from '@/core/time-units.js';

const DEVICE_NODE_BASE = 256;
type Token = readonly [string, string];

interface StatTokenServices {
  readonly bitwise: IntegerBitwiseOperations;
  readonly modeFormatter: StatModeStringFormatter;
  readonly numbers: NumericStatConverter;
  readonly typeNames: NodeStatTypeNameResolver;
}

/**
 * Builds the printf token value map for one stat target.
 */
export class TokenBuilder {
  private readonly services: StatTokenServices;

  /**
   * Creates a token builder from formatting services.
   *
   * @param bitwise The bitwise input.
   * @param modeFormatter The mode formatter input.
   * @param numbers The numbers input.
   * @param typeNames The type names input.
   */
  public constructor(
    bitwise: IntegerBitwiseOperations,
    modeFormatter: StatModeStringFormatter,
    numbers: NumericStatConverter,
    typeNames: NodeStatTypeNameResolver,
  ) {
    this.services = {
      bitwise,
      modeFormatter,
      numbers,
      typeNames,
    };
  }

  /**
   * Formats the quoted path name with an optional link target.
   *
   * @param view The view input.
   * @returns The resulting value.
   */
  private static linkName(view: Ro<StatView>): string {
    return typeof view.link === 'undefined'
      ? `'${view.requested}'`
      : `'${view.requested}' -> '${view.link}'`;
  }

  /**
   * Builds the complete token map for one stat target.
   *
   * @param view The view input.
   * @param user The user input.
   * @param group The group input.
   * @param mount The mount input.
   * @returns The resulting value.
   */
  public build(
    view: Ro<StatView>,
    user: string,
    group: string,
    mount: string,
  ): ReadonlyMap<string, string> {
    return new Map<string, string>([
      ...this.identityTokens(view),
      ['G', group],
      ['m', mount],
      ['U', user],
      ...this.timeTokens(view.stats),
    ]);
  }

  /**
   * Formats the birth timestamp or a dash when unavailable.
   *
   * @param stats The stats input.
   * @returns The resulting value.
   */
  private birthTime(stats: Ro<StatFileStats>): string {
    const { numbers } = this.services;
    if (numbers.toNumber(stats.birthtimeMs) === BirthTimeMarkers.unavailableMilliseconds) {
      return '-';
    }
    return stats.birthtime.toISOString();
  }

  /**
   * Builds file metadata and identity token pairs.
   *
   * @param view The view input.
   * @returns The resulting value.
   */
  private identityTokens(view: Ro<StatView>): Token[] {
    const { numbers } = this.services;
    return [
      ...this.modeTokens(view),
      ['b', String(numbers.toNumber(view.stats.blocks))],
      ['B', String(numbers.toNumber(view.stats.blksize))],
      ['C', '?'],
      ['d', String(numbers.toNumber(view.stats.dev))],
      ['D', numbers.toNumber(view.stats.dev).toString(NumberRadices.hexadecimal)],
      ['F', this.services.typeNames.resolve(view.stats)],
      ['g', String(numbers.toNumber(view.stats.gid))],
      ['h', String(numbers.toNumber(view.stats.nlink))],
      ['i', String(numbers.toNumber(view.stats.ino))],
      ['L', view.full],
      ['n', view.requested],
      ['N', TokenBuilder.linkName(view)],
      ['o', String(numbers.toNumber(view.stats.blksize))],
      ['r', numbers.toNumber(view.stats.rdev).toString(NumberRadices.hexadecimal)],
      ['s', String(numbers.toNumber(view.stats.size))],
      ['t', Math.floor(numbers.toNumber(view.stats.rdev) / DEVICE_NODE_BASE).toString(NumberRadices.hexadecimal)],
      ['T', (numbers.toNumber(view.stats.rdev) % DEVICE_NODE_BASE).toString(NumberRadices.hexadecimal)],
      ['u', String(numbers.toNumber(view.stats.uid))],
    ];
  }

  /**
   * Builds permission and mode token pairs.
   *
   * @param view The view input.
   * @returns The resulting value.
   */
  private modeTokens(view: Ro<StatView>): Token[] {
    const {
      bitwise,
      modeFormatter,
      numbers,
    } = this.services;
    const permissions: number = bitwise.and(
      numbers.toNumber(view.stats.mode),
      FileModeMasks.fullPermissions,
    );
    return [
      ['a', permissions.toString(NumberRadices.octal)],
      ['A', modeFormatter.format(view.stats)],
      ['f', numbers.toNumber(view.stats.mode).toString(NumberRadices.hexadecimal)],
    ];
  }

  /**
   * Builds timestamp and epoch token pairs.
   *
   * @param stats The stats input.
   * @returns The resulting value.
   */
  private timeTokens(stats: Ro<StatFileStats>): Token[] {
    const { numbers } = this.services;
    return [
      ['w', this.birthTime(stats)],
      ['W', String(Math.floor(numbers.toNumber(stats.birthtimeMs) / TimeUnits.millisecondsPerSecond))],
      ['x', stats.atime.toISOString()],
      ['X', String(Math.floor(numbers.toNumber(stats.atimeMs) / TimeUnits.millisecondsPerSecond))],
      ['y', stats.mtime.toISOString()],
      ['Y', String(Math.floor(numbers.toNumber(stats.mtimeMs) / TimeUnits.millisecondsPerSecond))],
      ['z', stats.ctime.toISOString()],
      ['Z', String(Math.floor(numbers.toNumber(stats.ctimeMs) / TimeUnits.millisecondsPerSecond))],
    ];
  }
}
