import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import type { FileModeCodec } from '@/core/fs/mode/file-mode-codec.js';
import type { FileTypeNameResolver } from '@/core/fs/paths/file-type-name-resolver.js';
import { IntegerBitwiseOperations } from '@/core/support/bitwise/integer-bitwise-operations.js';
import type { ModeStringFormatter } from '@/core/fs/paths/mode-string-formatter.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { NodeStatTypeNameResolver } from '@/core/fs/paths/node-stat-type-name-resolver.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import { PasswdGroupIdentityResolver } from '@/core/fs/ids/passwd-group-identity-resolver.js';
import { PosixFileModeCodec } from '@/core/fs/mode/posix-file-mode-codec.js';
import type { RegexGroups } from '@/core/support/regex/regex-groups.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { StatFormatParser } from './stat-format-parser.js';
import { StatModeStringFormatter } from '@/core/fs/paths/stat-mode-string-formatter.js';
import type { StatMountPointResolver } from './stat-mount-point-resolver.js';
import type { StatNumberConverter } from '@/core/fs/paths/stat-number-converter.js';
import { StatTerseFormatter } from './stat-terse-formatter.js';
import { StatTokenBuilder } from './stat-token-builder.js';
import type { StatView } from './stat-view.js';
import type { TextUtilities } from '@/core/support/text/text-utilities.js';
import { UnicodeTextUtilities } from '@/core/support/text/unicode-text-utilities.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Formats stat targets using default, terse, or printf-style output. */
export class StatFormatter {
  private readonly identity: FileIdentityResolver;

  private readonly modeCodec: FileModeCodec;

  private readonly modeFormatter: ModeStringFormatter;

  private readonly mounts: Ro<StatMountPointResolver>;

  private readonly numbers: StatNumberConverter;

  private readonly parser: StatFormatParser;

  private readonly runtime: Ro<Runtime>;

  private readonly terse: StatTerseFormatter;

  private readonly tokenBuilder: StatTokenBuilder;

  private readonly typeNames: FileTypeNameResolver;

  /** Creates a formatter from the runtime and shared mount resolver. */
  public constructor(runtime: Ro<Runtime>, mounts: Ro<StatMountPointResolver>) {
    const bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();
    const numbers: StatNumberConverter = new NumericStatConverter();
    const codec: FileModeCodec = new PosixFileModeCodec(runtime);
    const groups: RegexGroups = new NamedRegexGroups();
    const text: TextUtilities = new UnicodeTextUtilities(groups);
    const typeNames: FileTypeNameResolver = new NodeStatTypeNameResolver();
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

  /** Formats one stat target using the selected format mode. */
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

  /** Renders the default multi-line stat report. */
  private async defaultFormat(view: Ro<StatView>): Promise<string> {
    const {
      link,
      requested,
      stats,
    } = view;
    const user: string = await this.identity.lookupUser(this.numbers.toNumber(stats.uid));
    const group: string = await this.identity.lookupGroup(this.numbers.toNumber(stats.gid));
    const name: string = typeof link === 'undefined' ? `'${requested}'` : `'${requested}' -> '${link}'`;
    const birth: string = this.numbers.toNumber(stats.birthtimeMs) === ZERO ? '-' : stats.birthtime.toISOString();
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

  /** Resolves identity and mount values for the token builder. */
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
