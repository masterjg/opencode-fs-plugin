import { EIGHT } from '@/core/support/numbers/digits/eight.js';
import type { IntegerBitwiseOperations } from '@/core/support/integer-bitwise-operations.js';
import type { NodeStatTypeNameResolver } from '@/core/fs/paths/metadata/node-stat-type-name-resolver.js';
import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import { OCTAL_7777 } from '@/core/support/numbers/values/octal-7777.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SIXTEEN } from '@/core/support/numbers/values/sixteen.js';
import type { FileStats as StatFileStats } from './file-stats.js';
import type { StatModeStringFormatter } from '@/core/fs/paths/metadata/stat-mode-string-formatter.js';
import type { View as StatView } from './view.js';
import { THOUSAND } from '@/core/support/numbers/values/thousand.js';
import { ZERO } from '@/core/support/numbers/digits/zero.js';

const BYTE_COUNT = 256;
type Token = readonly [string, string];

interface StatTokenServices {
  readonly bitwise: IntegerBitwiseOperations;
  readonly modeFormatter: StatModeStringFormatter;
  readonly numbers: NumericStatConverter;
  readonly typeNames: NodeStatTypeNameResolver;
}

/** Builds the printf token value map for one stat target. */
export class TokenBuilder {
  private readonly services: StatTokenServices;

  /** Creates a token builder from formatting services. */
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

  /** Formats the quoted path name with an optional link target. */
  private static linkName(view: Ro<StatView>): string {
    return typeof view.link === 'undefined'
      ? `'${view.requested}'`
      : `'${view.requested}' -> '${view.link}'`;
  }

  /** Builds the complete token map for one stat target. */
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

  /** Formats the birth timestamp or a dash when unavailable. */
  private birthTime(stats: Ro<StatFileStats>): string {
    const { numbers } = this.services;
    if (numbers.toNumber(stats.birthtimeMs) === ZERO) {
      return '-';
    }
    return stats.birthtime.toISOString();
  }

  /** Builds file metadata and identity token pairs. */
  private identityTokens(view: Ro<StatView>): Token[] {
    const { numbers } = this.services;
    return [
      ...this.modeTokens(view),
      ['b', String(numbers.toNumber(view.stats.blocks))],
      ['B', String(numbers.toNumber(view.stats.blksize))],
      ['C', '?'],
      ['d', String(numbers.toNumber(view.stats.dev))],
      ['D', numbers.toNumber(view.stats.dev).toString(SIXTEEN)],
      ['F', this.services.typeNames.resolve(view.stats)],
      ['g', String(numbers.toNumber(view.stats.gid))],
      ['h', String(numbers.toNumber(view.stats.nlink))],
      ['i', String(numbers.toNumber(view.stats.ino))],
      ['L', view.full],
      ['n', view.requested],
      ['N', TokenBuilder.linkName(view)],
      ['o', String(numbers.toNumber(view.stats.blksize))],
      ['r', numbers.toNumber(view.stats.rdev).toString(SIXTEEN)],
      ['s', String(numbers.toNumber(view.stats.size))],
      ['t', Math.floor(numbers.toNumber(view.stats.rdev) / BYTE_COUNT).toString(SIXTEEN)],
      ['T', (numbers.toNumber(view.stats.rdev) % BYTE_COUNT).toString(SIXTEEN)],
      ['u', String(numbers.toNumber(view.stats.uid))],
    ];
  }

  /** Builds permission and mode token pairs. */
  private modeTokens(view: Ro<StatView>): Token[] {
    const {
      bitwise,
      modeFormatter,
      numbers,
    } = this.services;
    return [
      ['a', bitwise.and(numbers.toNumber(view.stats.mode), OCTAL_7777).toString(EIGHT)],
      ['A', modeFormatter.format(view.stats)],
      ['f', numbers.toNumber(view.stats.mode).toString(SIXTEEN)],
    ];
  }

  /** Builds timestamp and epoch token pairs. */
  private timeTokens(stats: Ro<StatFileStats>): Token[] {
    const { numbers } = this.services;
    return [
      ['w', this.birthTime(stats)],
      ['W', String(Math.floor(numbers.toNumber(stats.birthtimeMs) / THOUSAND))],
      ['x', stats.atime.toISOString()],
      ['X', String(Math.floor(numbers.toNumber(stats.atimeMs) / THOUSAND))],
      ['y', stats.mtime.toISOString()],
      ['Y', String(Math.floor(numbers.toNumber(stats.mtimeMs) / THOUSAND))],
      ['z', stats.ctime.toISOString()],
      ['Z', String(Math.floor(numbers.toNumber(stats.ctimeMs) / THOUSAND))],
    ];
  }
}
