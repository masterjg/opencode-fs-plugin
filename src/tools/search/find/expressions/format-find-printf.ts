import * as path from 'node:path';
import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import { FileModeMasks } from '@/core/fs/mode/file-mode-masks.js';
import type { MatchView as FindMatchView } from '@/tools/search/find/match-view.js';
import { IntegerBitwiseOperations } from '@/core/integer-bitwise-operations.js';
import { FindType as MatchFindType } from '@/tools/search/find/match/find-type.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { NodeStatTypeNameResolver } from '@/core/fs/paths/metadata/node-stat-type-name-resolver.js';
import { NumberRadices } from '@/core/number-radices.js';
import { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import { PasswdGroupIdentityResolver } from '@/core/fs/ids/passwd-group-identity-resolver.js';
import { FileModeCodec as PosixFileModeCodec } from '@/core/fs/mode/posix/file-mode-codec.js';
import type { PrintfValues } from '@/tools/search/find/expressions/printf-values.js';
import { RenderFindPrintfTemplate } from '@/tools/search/find/expressions/render-find-printf-template.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { StatModeStringFormatter } from '@/core/fs/paths/metadata/stat-mode-string-formatter.js';
import type { Stats } from 'node:fs';
import { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

const BLOCKS_PER_KIBIBYTE = 2;

interface PrintfStatSources {
  readonly fstype: string;
  readonly group: string;
  readonly user: string;
}

/**
 * Renders GNU `-printf` directives and escapes for one find match.
 */
export class FormatFindPrintf {
  private readonly bitwise: IntegerBitwiseOperations = new IntegerBitwiseOperations();

  private readonly identity: Ro<FileIdentityResolver>;

  private readonly modeFormatter: StatModeStringFormatter;

  private readonly runtime: Ro<Runtime>;

  private readonly template: RenderFindPrintfTemplate;

  private readonly typeNames: NodeStatTypeNameResolver = new NodeStatTypeNameResolver();

  private readonly types: MatchFindType;

  /**
   * Creates a printf formatter backed by runtime services.
   *
   * @param runtime The runtime input.
   */
  public constructor(runtime: Ro<Runtime>) {
    this.identity = new PasswdGroupIdentityResolver(runtime);
    this.modeFormatter = new StatModeStringFormatter(new PosixFileModeCodec(runtime), new NumericStatConverter());
    this.runtime = runtime;
    this.template = new RenderFindPrintfTemplate(new UnicodeTextUtilities(new NamedRegexGroups()));
    this.types = new MatchFindType(runtime);
  }

  /**
   * Formats one match view with the requested printf template.
   *
   * @param view The view input.
   * @param format The format input.
   * @returns The resulting value.
   */
  public async format(view: Ro<FindMatchView>, format: string): Promise<string> {
    const values: Ro<PrintfValues> = await this.values(view);
    return this.template.apply(
      view.stats,
      format,
      values,
    );
  }

  /**
   * Reads a symlink target for `%l`, tolerating read failures.
   *
   * @param view The view input.
   * @returns The resulting value.
   */
  private async linkTarget(view: Ro<FindMatchView>): Promise<string> {
    if (!view.stats.isSymbolicLink()) {
      return '';
    }
    try {
      return await this.runtime.fs.readlink(view.full);
    } catch {
      return '';
    }
  }

  /**
   * Builds path, depth, and type directive values.
   *
   * @param view The view input.
   * @param link The link input.
   * @param relative The relative input.
   * @returns The resulting value.
   */
  private pathValues(
    view: Ro<FindMatchView>,
    link: string,
    relative: string,
  ): [string, string][] {
    return [
      ['d', String(view.depth)],
      ['f', path.basename(view.display)],
      ['h', path.dirname(view.display)],
      ['l', link],
      ['p', view.display],
      ['P', relative],
      ['y', this.types.typeOf(view.stats)],
      ['Y', this.typeNames.resolve(view.stats)],
    ];
  }

  /**
   * Builds numeric, time, owner, and type directive values.
   *
   * @param stats The stats input.
   * @param sources The sources input.
   * @returns The resulting value.
   */
  private statValues(stats: Ro<Stats>, sources: PrintfStatSources): [string, string][] {
    return [
      ['a', stats.atime.toISOString()],
      ['A', stats.atime.toISOString()],
      ['b', String(stats.blocks)],
      ['c', stats.ctime.toISOString()],
      ['C', stats.ctime.toISOString()],
      ['D', String(stats.dev)],
      ['F', sources.fstype],
      ['g', String(stats.gid)],
      ['G', sources.group],
      ['i', String(stats.ino)],
      ['k', String(Math.ceil(stats.blocks / BLOCKS_PER_KIBIBYTE))],
      ['m', this.bitwise.and(stats.mode, FileModeMasks.fullPermissions).toString(NumberRadices.octal)],
      ['M', this.modeFormatter.format(stats)],
      ['n', String(stats.nlink)],
      ['s', String(stats.size)],
      ['t', stats.mtime.toISOString()],
      ['T', stats.mtime.toISOString()],
      ['u', String(stats.uid)],
      ['U', sources.user],
    ];
  }

  /**
   * Builds the full directive value map for one match view.
   *
   * @param view The view input.
   * @returns The resulting value.
   */
  private async values(view: Ro<FindMatchView>): Promise<PrintfValues> {
    const {
      full,
      root,
      stats,
    } = view;
    const link: string = await this.linkTarget(view);
    const relative: string = path.relative(root, full);
    const fstype: string = await this.types.filesystemType(
      full,
      stats.dev,
    );
    const sources: PrintfStatSources = {
      fstype,
      group: await this.identity.lookupGroup(stats.gid),
      user: await this.identity.lookupUser(stats.uid),
    };
    return new Map<string, string>([
      ...this.pathValues(
        view,
        link,
        relative,
      ),
      ...this.statValues(stats, sources),
    ]);
  }
}
