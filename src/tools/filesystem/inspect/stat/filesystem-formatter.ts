import type { BigIntStatsFs, StatsFs } from 'node:fs';
import { ErrnoErrorNormalizer } from '@/core/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/operations/error-mapping-fs-call-runner.js';
import { FilesystemTypeNameResolver } from '@/core/fs/paths/metadata/filesystem-type-name-resolver.js';
import type { FsCallRunner } from '@/core/fs/paths/operations/fs-call-runner.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { NumberRadices } from '@/core/number-radices.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { FormatParser as StatFormatParser } from '@/tools/filesystem/inspect/stat/format-parser.js';
import type { Input as StatInput } from '@/tools/filesystem/inspect/stat/input.js';
import { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

const NAMELEN = '255';

/**
 * Formats stat -f filesystem status blocks and format tokens.
 */
export class FilesystemFormatter {
  private readonly calls: FsCallRunner = new ErrorMappingFsCallRunner(new ErrnoErrorNormalizer());

  private readonly formatParser: StatFormatParser;

  private readonly numbers: NumericStatConverter = new NumericStatConverter();

  private readonly typeNames: FilesystemTypeNameResolver = new FilesystemTypeNameResolver();

  /**
   * Creates a filesystem formatter with text parsing helpers.
   */
  public constructor() {
    const groups: NamedRegexGroups = new NamedRegexGroups();
    this.formatParser = new StatFormatParser(new UnicodeTextUtilities(groups), groups);
  }

  /**
   * Formats one filesystem status block or format string.
   *
   * @param runtime The runtime input.
   * @param requested The requested input.
   * @param full The full input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async format(
    runtime: Ro<Runtime>,
    requested: string,
    full: string,
    input: Ro<StatInput>,
  ): Promise<string> {
    const stats: StatsFs | BigIntStatsFs = await this.readStats(runtime, full);
    const typeHex: string = this.numbers.toNumber(stats.type).toString(NumberRadices.hexadecimal);
    const fsid: string = await runtime.filesystemId(full) ?? typeHex;
    const typeName: string = this.typeNames.resolve(stats.type);
    if (typeof input.format !== 'undefined') {
      return this.formatParser.render(
        input.format,
        this.tokens(
          requested,
          stats,
          fsid,
          typeHex,
          typeName,
        ),
      );
    }
    return this.defaultText(
      requested,
      stats,
      fsid,
      typeName,
    );
  }

  /**
   * Renders the default human-readable filesystem status block.
   *
   * @param requested The requested input.
   * @param stats The stats input.
   * @param fsid The fsid input.
   * @param typeName The type name input.
   * @returns The resulting value.
   */
  private defaultText(
    requested: string,
    stats: Ro<StatsFs | BigIntStatsFs>,
    fsid: string,
    typeName: string,
  ): string {
    const blockSize: string = String(this.numbers.toNumber(stats.bsize));
    const fundamental: string = String(this.numbers.toNumber(stats.frsize));
    return [
      `  File: "${requested}"`,
      `    ID: ${fsid} Namelen: ${NAMELEN}     Type: ${typeName}`,
      `Block size: ${blockSize}       Fundamental block size: ${fundamental}`,
      `Blocks: Total: ${String(this.numbers.toNumber(stats.blocks))}`
      + `    Free: ${String(this.numbers.toNumber(stats.bfree))}`
      + `    Available: ${String(this.numbers.toNumber(stats.bavail))}`,
      `Inodes: Total: ${String(this.numbers.toNumber(stats.files))}`
      + `    Free: ${String(this.numbers.toNumber(stats.ffree))}`,
    ].join('\n');
  }

  /**
   * Reads statfs for a target with error mapping.
   *
   * @param runtime The runtime input.
   * @param full The full input.
   * @returns The resulting value.
   */
  private async readStats(runtime: Ro<Runtime>, full: string): Promise<StatsFs | BigIntStatsFs> {
    return await this.calls.run(
      async (): Promise<StatsFs | BigIntStatsFs> => await runtime.fs.statfs(full),
      'access',
    );
  }

  /**
   * Builds printf token values for filesystem status.
   *
   * @param requested The requested input.
   * @param stats The stats input.
   * @param fsid The fsid input.
   * @param typeHex The type hex input.
   * @param typeName The type name input.
   * @returns The resulting value.
   */
  private tokens(
    requested: string,
    stats: Ro<StatsFs | BigIntStatsFs>,
    fsid: string,
    typeHex: string,
    typeName: string,
  ): ReadonlyMap<string, string> {
    return new Map<string, string>([
      ['a', String(this.numbers.toNumber(stats.bavail))],
      ['b', String(this.numbers.toNumber(stats.blocks))],
      ['c', String(this.numbers.toNumber(stats.files))],
      ['d', String(this.numbers.toNumber(stats.ffree))],
      ['f', String(this.numbers.toNumber(stats.bfree))],
      ['i', fsid],
      ['l', NAMELEN],
      ['n', requested],
      ['s', String(this.numbers.toNumber(stats.bsize))],
      ['S', String(this.numbers.toNumber(stats.frsize))],
      ['t', typeHex],
      ['T', typeName],
    ]);
  }
}
