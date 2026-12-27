import * as path from 'node:path';
import type { BitwiseOperations } from '@/core/support/bitwise/bitwise-operations.js';
import { EIGHT } from '@/core/support/numbers/eight.js';
import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import type { FileTypeNameResolver } from '@/core/fs/paths/file-type-name-resolver.js';
import type { FindMatchView } from './find-match-view.js';
import { IntegerBitwiseOperations } from '@/core/support/bitwise/integer-bitwise-operations.js';
import { MatchFindType } from './match-find-type.js';
import type { ModeStringFormatter } from '@/core/fs/paths/mode-string-formatter.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { NodeStatTypeNameResolver } from '@/core/fs/paths/node-stat-type-name-resolver.js';
import { NumericStatConverter } from '@/core/fs/paths/numeric-stat-converter.js';
import { OCTAL_7777 } from '@/core/support/numbers/octal-7777.js';
import { ONE } from '@/core/support/numbers/one.js';
import { PasswdGroupIdentityResolver } from '@/core/fs/ids/passwd-group-identity-resolver.js';
import { PosixFileModeCodec } from '@/core/fs/mode/posix-file-mode-codec.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { StatModeStringFormatter } from '@/core/fs/paths/stat-mode-string-formatter.js';
import type { Stats } from 'node:fs';
import type { TextUtilities } from '@/core/support/text/text-utilities.js';
import { THOUSAND } from '@/core/support/numbers/thousand.js';
import { TWO } from '@/core/support/numbers/two.js';
import { UnicodeTextUtilities } from '@/core/support/text/unicode-text-utilities.js';
import { ZERO } from '@/core/support/numbers/zero.js';

type PrintfTimeField = 'A' | 'C' | 'T';
type PrintfValues = ReadonlyMap<string, string>;

interface DirectiveResult {
  readonly index: number;
  readonly text: string;
}

interface PrintfStatSources {
  readonly fstype: string;
  readonly group: string;
  readonly user: string;
}

/** Renders GNU `-printf` directives and escapes for one find match. */
export class FormatFindPrintf {
  private readonly absent: undefined = NO_VALUE;

  private readonly bitwise: Ro<BitwiseOperations> = new IntegerBitwiseOperations();

  private readonly identity: Ro<FileIdentityResolver>;

  private readonly modeFormatter: Ro<ModeStringFormatter>;

  private readonly runtime: Ro<Runtime>;

  private readonly texts: Ro<TextUtilities>;

  private readonly thousand: number = THOUSAND;

  private readonly typeNames: Ro<FileTypeNameResolver> = new NodeStatTypeNameResolver();

  private readonly types: Ro<MatchFindType>;

  /** Creates a printf formatter backed by runtime services. */
  public constructor(runtime: Ro<Runtime>) {
    this.identity = new PasswdGroupIdentityResolver(runtime);
    this.modeFormatter = new StatModeStringFormatter(new PosixFileModeCodec(runtime), new NumericStatConverter());
    this.runtime = runtime;
    this.texts = new UnicodeTextUtilities(new NamedRegexGroups());
    this.types = new MatchFindType(runtime);
  }

  /** Formats one match view with the requested printf template. */
  public async format(view: FindMatchView, format: string): Promise<string> {
    const values: PrintfValues = await this.values(view);
    return this.apply(
      view.stats,
      format,
      values,
    );
  }

  /** Walks the template applying escapes and directives. */
  private apply(
    stats: Ro<Stats>,
    format: string,
    values: PrintfValues,
  ): string {
    let output: string = '';
    let index: number = ZERO;
    while (index < format.length) {
      const char: string = format.charAt(index);
      if (char === '\\') {
        output += this.escapeChar(format[index + ONE]);
        index += TWO;
      } else if (char === '%') {
        const rendered: DirectiveResult = this.directive(
          format,
          index,
          stats,
          values,
        );
        output += rendered.text;
        index = rendered.index + ONE;
      } else {
        output += char;
        index += ONE;
      }
    }
    return output;
  }

  /** Expands one percent directive at the current template index. */
  private directive(
    format: string,
    index: number,
    stats: Ro<Stats>,
    values: PrintfValues,
  ): DirectiveResult {
    const next: string | undefined = format[index + ONE];
    if (typeof next === 'undefined') {
      return { index, text: '%' };
    }
    if (next === '%') {
      return { index: index + ONE, text: '%' };
    }
    const time: PrintfTimeField | undefined = this.timeField(next);
    if (typeof time !== 'undefined' && format[index + TWO] === '@') {
      return {
        index: index + TWO,
        text: this.epochSeconds(stats, time),
      };
    }
    return { index: index + ONE, text: values.get(next) ?? `%${next}` };
  }

  /** Formats a `%A@`, `%C@`, or `%T@` epoch-seconds directive. */
  private epochSeconds(stats: Ro<Stats>, field: PrintfTimeField): string {
    let value: number = stats.mtimeMs;
    if (field === 'A') {
      value = stats.atimeMs;
    } else if (field === 'C') {
      value = stats.ctimeMs;
    }
    return String(Math.floor(value / this.thousand));
  }

  /** Decodes one backslash escape, including NUL. */
  private escapeChar(escaped: string | undefined): string {
    const value: string = escaped ?? '';
    return value === '0' ? '\0' : this.texts.decodeCharEscape(value);
  }

  /** Reads a symlink target for `%l`, tolerating read failures. */
  private async linkTarget(view: FindMatchView): Promise<string> {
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
    view: FindMatchView,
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

  /** Classifies an epoch-time directive letter. */
  private timeField(field: string): PrintfTimeField | undefined {
    if (field === 'A' || field === 'C' || field === 'T') {
      return field;
    }
    return this.absent;
  }

  /** Builds the full directive value map for one match view. */
  private async values(view: FindMatchView): Promise<PrintfValues> {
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
