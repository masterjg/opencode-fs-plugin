import { BirthTimeMarkers } from '@/tools/filesystem/inspect/stat/birth-time-markers.js';
import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import type { FileModeCodec } from '@/core/fs/mode/file-mode-codec.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { NodeStatTypeNameResolver } from '@/core/fs/paths/metadata/node-stat-type-name-resolver.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import { PasswdGroupIdentityResolver } from '@/core/fs/ids/passwd-group-identity-resolver.js';
import { FileModeCodec as PosixFileModeCodec } from '@/core/fs/mode/posix/file-mode-codec.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { FormatParser as StatFormatParser } from '@/tools/filesystem/inspect/stat/format-parser.js';
import { StatModeStringFormatter } from '@/core/fs/paths/metadata/stat-mode-string-formatter.js';
import type {
  MountPointResolver as StatMountPointResolver,
} from '@/tools/filesystem/inspect/stat/mount-point-resolver.js';
import { TerseFormatter as StatTerseFormatter } from '@/tools/filesystem/inspect/stat/terse-formatter.js';
import { TokenBuilder as StatTokenBuilder } from '@/tools/filesystem/inspect/stat/token-builder.js';
import type { View as StatView } from '@/tools/filesystem/inspect/stat/view.js';
import { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

/**
 * Formats stat targets using default, terse, or printf-style output.
 */
export class Formatter {
  private readonly identity: FileIdentityResolver;

  private readonly modeCodec: FileModeCodec;

  private readonly modeFormatter: StatModeStringFormatter;

  private readonly mounts: Ro<StatMountPointResolver>;

  private readonly numbers: NumericStatConverter;

  private readonly parser: StatFormatParser;

  private readonly runtime: Ro<Runtime>;

  private readonly terse: StatTerseFormatter;

  private readonly tokenBuilder: StatTokenBuilder;

  private readonly typeNames: NodeStatTypeNameResolver;

  /**
   * Creates a formatter from the runtime and shared mount resolver.
   *
   * @param runtime The runtime input.
   * @param mounts The mounts input.
   */
  public constructor(runtime: Ro<Runtime>, mounts: Ro<StatMountPointResolver>) {
    const bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();
    const numbers: NumericStatConverter = new NumericStatConverter();
    const codec: FileModeCodec = new PosixFileModeCodec(runtime);
    const groups: NamedRegexGroups = new NamedRegexGroups();
    const text: UnicodeTextUtilities = new UnicodeTextUtilities(groups);
    const typeNames: NodeStatTypeNameResolver = new NodeStatTypeNameResolver();
    this.identity = new PasswdGroupIdentityResolver(runtime);
    this.modeCodec = codec;
    this.modeFormatter = new StatModeStringFormatter(codec, numbers);
    this.mounts = mounts;
    this.numbers = numbers;
    this.parser = new StatFormatParser(text, groups);
    this.runtime = runtime;
    this.terse = new StatTerseFormatter(numbers);
    this.tokenBuilder = new StatTokenBuilder(
      bitwise,
      this.modeFormatter,
      numbers,
      typeNames,
    );
    this.typeNames = typeNames;
  }

  /**
   * Formats one stat target using the selected format mode.
   *
   * @param view The view input.
   * @returns The resulting value.
   */
  public async formatEntry(view: Ro<StatView>): Promise<string> {
    const format: string | undefined = view.input.format;
    if (typeof format === 'undefined') {
      if (view.input.terse ?? false) {
        return this.terse.format(view);
      }
      return await this.defaultFormat(view);
    }
    return this.parser.render(format, await this.formatValues(view));
  }

  /**
   * Formats the birth timestamp or a dash when unavailable.
   *
   * @param view The view input.
   * @returns The resulting value.
   */
  private birth(view: Ro<StatView>): string {
    return this.numbers.toNumber(view.stats.birthtimeMs) === BirthTimeMarkers.unavailableMilliseconds
      ? '-'
      : view.stats.birthtime.toISOString();
  }

  /**
   * Renders the default multi-line stat report.
   *
   * @param view The view input.
   * @returns The resulting value.
   */
  private async defaultFormat(view: Ro<StatView>): Promise<string> {
    const {
      link,
      requested,
      stats,
    } = view;
    const user: string = await this.identity.lookupUser(this.numbers.toNumber(stats.uid));
    const group: string = await this.identity.lookupGroup(this.numbers.toNumber(stats.gid));
    const name: string = typeof link === 'undefined' ? `'${requested}'` : `'${requested}' -> '${link}'`;
    const birth: string = this.birth(view);
    const sizeLine: string = `  Size: ${String(this.numbers.toNumber(stats.size))}`
      + `\tBlocks: ${String(this.numbers.toNumber(stats.blocks))}`
      + `\tIO Block: ${String(this.numbers.toNumber(stats.blksize))}  ${this.typeNames.resolve(stats)}`;
    const deviceLine: string = `Device: ${String(this.numbers.toNumber(stats.dev))}`
      + `\tInode: ${String(this.numbers.toNumber(stats.ino))}`
      + `\tLinks: ${String(this.numbers.toNumber(stats.nlink))}`;
    const accessLine: string = `Access: (${this.modeCodec.formatOctal(this.numbers.toNumber(stats.mode))}`
      + `/${this.modeFormatter.format(stats)})  Uid: (${String(this.numbers.toNumber(stats.uid))}/${user})`
      + `   Gid: (${String(this.numbers.toNumber(stats.gid))}/${group})`;
    return [
      `  File: ${name}`,
      sizeLine,
      deviceLine,
      accessLine,
      `Access: ${stats.atime.toISOString()}`,
      `Modify: ${stats.mtime.toISOString()}`,
      `Change: ${stats.ctime.toISOString()}`,
      ` Birth: ${birth}`,
    ].join('\n');
  }

  /**
   * Resolves identity and mount values for the token builder.
   *
   * @param view The view input.
   * @returns The resulting value.
   */
  private async formatValues(view: Ro<StatView>): Promise<ReadonlyMap<string, string>> {
    const user: string = await this.identity.lookupUser(this.numbers.toNumber(view.stats.uid));
    const group: string = await this.identity.lookupGroup(this.numbers.toNumber(view.stats.gid));
    const mount: string = await this.mounts.resolve(this.runtime, view.full);
    return this.tokenBuilder.build(
      view,
      user,
      group,
      mount,
    );
  }
}
