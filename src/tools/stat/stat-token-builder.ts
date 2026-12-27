import type { BitwiseOperations } from '@/core/support/bitwise/bitwise-operations.js';
import { EIGHT } from '@/core/support/numbers/eight.js';
import type { FileTypeNameResolver } from '@/core/fs/paths/file-type-name-resolver.js';
import type { ModeStringFormatter } from '@/core/fs/paths/mode-string-formatter.js';
import { OCTAL_7777 } from '@/core/support/numbers/octal-7777.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import { SIXTEEN } from '@/core/support/numbers/sixteen.js';
import type { StatFileStats } from './stat-file-stats.js';
import type { StatNumberConverter } from '@/core/fs/paths/stat-number-converter.js';
import type { StatView } from './stat-view.js';
import { THOUSAND } from '@/core/support/numbers/thousand.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const BYTE_COUNT = 256;
type Token = readonly [string, string];

/** Builds the printf token value map for one stat target. */
export class StatTokenBuilder {
  private readonly bitwise: Ro<BitwiseOperations>;

  private readonly modeFormatter: Ro<ModeStringFormatter>;

  private readonly numbers: Ro<StatNumberConverter>;

  private readonly typeNames: Ro<FileTypeNameResolver>;

  /** Creates a token builder from formatting services. */
  public constructor(
    bitwise: Ro<BitwiseOperations>,
    modeFormatter: Ro<ModeStringFormatter>,
    numbers: Ro<StatNumberConverter>,
    typeNames: Ro<FileTypeNameResolver>,
  ) {
    this.bitwise = bitwise;
    this.modeFormatter = modeFormatter;
    this.numbers = numbers;
    this.typeNames = typeNames;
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
    if (this.numbers.toNumber(stats.birthtimeMs) === ZERO) {
      return '-';
    }
    return stats.birthtime.toISOString();
  }

  /** Builds file metadata and identity token pairs. */
  private identityTokens(view: Ro<StatView>): Token[] {
    return [
      ['a', this.bitwise.and(this.numbers.toNumber(view.stats.mode), OCTAL_7777).toString(EIGHT)],
      ['A', this.modeFormatter.format(view.stats)],
      ['b', String(this.numbers.toNumber(view.stats.blocks))],
      ['B', String(this.numbers.toNumber(view.stats.blksize))],
      ['C', '?'],
      ['d', String(this.numbers.toNumber(view.stats.dev))],
      ['F', this.typeNames.resolve(view.stats)],
      ['f', this.numbers.toNumber(view.stats.mode).toString(SIXTEEN)],
      ['g', String(this.numbers.toNumber(view.stats.gid))],
      ['h', String(this.numbers.toNumber(view.stats.nlink))],
      ['i', String(this.numbers.toNumber(view.stats.ino))],
      ['L', view.full],
      ['n', view.requested],
      ['N', this.linkName(view)],
      ['o', String(this.numbers.toNumber(view.stats.blksize))],
      ['r', this.numbers.toNumber(view.stats.rdev).toString(SIXTEEN)],
      ['s', String(this.numbers.toNumber(view.stats.size))],
      ['t', Math.floor(this.numbers.toNumber(view.stats.rdev) / BYTE_COUNT).toString(SIXTEEN)],
      ['T', (this.numbers.toNumber(view.stats.rdev) % BYTE_COUNT).toString(SIXTEEN)],
      ['u', String(this.numbers.toNumber(view.stats.uid))],
    ];
  }

  /** Formats the quoted path name with an optional link target. */
  private linkName(view: Ro<StatView>): string {
    return typeof view.link === 'undefined'
      ? `'${view.requested}'`
      : `'${view.requested}' -> '${view.link}'`;
  }

  /** Builds timestamp and epoch token pairs. */
  private timeTokens(stats: Ro<StatFileStats>): Token[] {
    return [
      ['w', this.birthTime(stats)],
      ['W', String(Math.floor(this.numbers.toNumber(stats.birthtimeMs) / THOUSAND))],
      ['x', stats.atime.toISOString()],
      ['X', String(Math.floor(this.numbers.toNumber(stats.atimeMs) / THOUSAND))],
      ['y', stats.mtime.toISOString()],
      ['Y', String(Math.floor(this.numbers.toNumber(stats.mtimeMs) / THOUSAND))],
      ['z', stats.ctime.toISOString()],
      ['Z', String(Math.floor(this.numbers.toNumber(stats.ctimeMs) / THOUSAND))],
    ];
  }
}
