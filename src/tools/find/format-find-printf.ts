import * as path from 'node:path';
import type { BitwiseOperations } from '@/core/support/bitwise/bitwise-operations.js';
import { EIGHT } from '@/core/support/numbers/eight.js';
import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import type { FileTypeNameResolver } from '@/core/fs/paths/file-type-name-resolver.js';
import type { FindMatchView } from './find-match-view.js';
import type { FindPrintfFormatting } from './find-printf-formatting.js';
import type { FindPrintfTemplate } from './find-printf-template.js';
import type { FindTypeMatching } from './find-type-matching.js';
import { IntegerBitwiseOperations } from '@/core/support/bitwise/integer-bitwise-operations.js';
import { MatchFindType } from './match-find-type.js';
import type { ModeStringFormatter } from '@/core/fs/paths/mode-string-formatter.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { NodeStatTypeNameResolver } from '@/core/fs/paths/node-stat-type-name-resolver.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import { OCTAL_7777 } from '@/core/support/numbers/octal-7777.js';
import { PasswdGroupIdentityResolver } from '@/core/fs/ids/passwd-group-identity-resolver.js';
import { PosixFileModeCodec } from '@/core/fs/mode/posix-file-mode-codec.js';
import type { PrintfValues } from './printf-values.js';
import { RenderFindPrintfTemplate } from './render-find-printf-template.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { StatModeStringFormatter } from '@/core/fs/paths/stat-mode-string-formatter.js';
import type { Stats } from 'node:fs';
import { TWO } from '@/core/support/numbers/two.js';
import { UnicodeTextUtilities } from '@/core/support/text/unicode-text-utilities.js';

interface PrintfStatSources {
  readonly fstype: string;
  readonly group: string;
  readonly user: string;
}

/** Renders GNU `-printf` directives and escapes for one find match. */
export class FormatFindPrintf implements FindPrintfFormatting {
  private readonly bitwise: Ro<BitwiseOperations> = new IntegerBitwiseOperations();

  private readonly identity: Ro<FileIdentityResolver>;

  private readonly modeFormatter: Ro<ModeStringFormatter>;

  private readonly runtime: Ro<Runtime>;

  private readonly template: Ro<FindPrintfTemplate>;

  private readonly typeNames: Ro<FileTypeNameResolver> = new NodeStatTypeNameResolver();

  private readonly types: Ro<FindTypeMatching>;

  /** Creates a printf formatter backed by runtime services. */
  public constructor(runtime: Ro<Runtime>) {
    this.identity = new PasswdGroupIdentityResolver(runtime);
    this.modeFormatter = new StatModeStringFormatter(new PosixFileModeCodec(runtime), new NumericStatConverter());
    this.runtime = runtime;
    this.template = new RenderFindPrintfTemplate(new UnicodeTextUtilities(new NamedRegexGroups()));
    this.types = new MatchFindType(runtime);
  }

  /** Formats one match view with the requested printf template. */
  public async format(view: Ro<FindMatchView>, format: string): Promise<string> {
    const values: Ro<PrintfValues> = await this.values(view);
    return this.template.apply(
      view.stats,
      format,
      values,
    );
  }

  /** Reads a symlink target for `%l`, tolerating read failures. */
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

  /** Builds path, depth, and type directive values. */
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

  /** Builds numeric, time, owner, and type directive values. */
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
      ['k', String(Math.ceil(stats.blocks / TWO))],
      ['m', this.bitwise.and(stats.mode, OCTAL_7777).toString(EIGHT)],
      ['M', this.modeFormatter.format(stats)],
      ['n', String(stats.nlink)],
      ['s', String(stats.size)],
      ['t', stats.mtime.toISOString()],
      ['T', stats.mtime.toISOString()],
      ['u', String(stats.uid)],
      ['U', sources.user],
    ];
  }

  /** Builds the full directive value map for one match view. */
  private async values(view: Ro<FindMatchView>): Promise<PrintfValues> {
    const {
      full,
      patterns,
      root,
      stats,
    } = view;
    const link: string = await this.linkTarget(view);
    const relative: string = path.relative(root, full);
    const fstype: string = await this.types.filesystemType(
      full,
      patterns.fstypeCache,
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
