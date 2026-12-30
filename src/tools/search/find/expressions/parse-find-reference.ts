import type { FileIdentityResolver } from '@/core/fs/ids/file-identity-resolver.js';
import type { FileMetadataReader } from '@/core/fs/paths/metadata/file-metadata-reader.js';
import type { Input as FindInput } from '@/tools/search/find/input.js';
import { FindNamedIdResolver } from '@/tools/search/find/expressions/find-named-id-resolver.js';
import type { NewerXy as FindNewerXY } from '@/tools/search/find/expressions/newer-xy.js';
import type { Patterns as FindPatterns } from '@/tools/search/find/patterns.js';
import type { TimeLetter as FindTimeLetter } from '@/tools/search/find/expressions/time-letter.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { FindTime as MatchFindTime } from '@/tools/search/find/match/find-time.js';
import type { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import type { NumericStatConverter } from '@/core/fs/paths/metadata/numeric-stat-converter.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Stats } from 'node:fs';

const NEWER_XY_PATTERN: RegExp = /^(?<x>[a-zA-Z])(?<y>[a-zA-Z]):(?<reference>.+)$/u;

const NEWER_XY_ERROR = 'newerXY must look like mm:/path.';

/**
 * Resolves `-newer`, `-newerXY`, `-samefile`, and owner references.
 */
export class ParseFindReference {
  private readonly dependencies: Ro<ParseFindReferenceDependencies>;

  private readonly ids: FindNamedIdResolver;

  /**
   * Creates a reference resolver with injected collaborators.
   *
   * @param dependencies The dependencies input.
   */
  public constructor(dependencies: Ro<ParseFindReferenceDependencies>) {
    this.dependencies = dependencies;
    this.ids = new FindNamedIdResolver(dependencies.identity);
  }

  /**
   * Resolves references and owner names into compiled find predicates.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param patterns The patterns input.
   * @returns The resulting value.
   */
  public async resolve(
    ctx: Ro<RunContext>,
    input: Ro<FindInput>,
    patterns: Ro<FindPatterns>,
  ): Promise<FindPatterns> {
    const newer: number | undefined = typeof input.newer === 'undefined'
      ? patterns.newer
      : await this.mtimeOf(ctx, input.newer);
    const newerXY: FindNewerXY | undefined = typeof input.newerXY === 'undefined'
      ? patterns.newerXY
      : await this.parseNewerXY(ctx, input.newerXY);
    const samefile = await this.samefileFor(
      ctx,
      input.samefile,
      patterns.samefile,
    );
    const gid: number | null | undefined = input.gid ?? await this.ids.resolve(input.group, 'group');
    const uid: number | null | undefined = input.uid ?? await this.ids.resolve(input.user, 'user');
    return {
      ...patterns,
      gid,
      newer,
      newerXY,
      samefile,
      uid,
    };
  }

  /**
   * Validates and converts one GNU time-letter capture.
   *
   * @param groups The groups input.
   * @param key The key input.
   * @returns The resulting value.
   */
  private letter(groups: Ro<Record<string, string>>, key: 'x' | 'y'): FindTimeLetter {
    const value: string = this.dependencies.regexGroups.text(
      groups,
      key,
      '',
    );
    if (value === 'a' || value === 'B' || value === 'c' || value === 'm') {
      return value;
    }
    throw new FsError(NEWER_XY_ERROR, 'invalid');
  }

  /**
   * Reads the mtime milliseconds of a `-newer` reference.
   *
   * @param ctx The ctx input.
   * @param reference The reference input.
   * @returns The resulting value.
   */
  private async mtimeOf(ctx: Ro<RunContext>, reference: string): Promise<number> {
    const stats: Stats = await this.referenceStats(ctx, reference);
    return this.dependencies.numbers.toNumber(stats.mtimeMs);
  }

  /**
   * Parses and resolves a GNU `XY:path` newer expression.
   *
   * @param ctx The ctx input.
   * @param expression The expression input.
   * @returns The resulting value.
   */
  private async parseNewerXY(ctx: Ro<RunContext>, expression: string): Promise<FindNewerXY> {
    const match: RegExpExecArray | null = NEWER_XY_PATTERN.exec(expression);
    if (match === null) {
      throw new FsError(NEWER_XY_ERROR, 'invalid');
    }
    const groups: Record<string, string> = this.dependencies.regexGroups.match(match);
    const xLetter: FindTimeLetter = this.letter(groups, 'x');
    const yLetter: FindTimeLetter = this.letter(groups, 'y');
    const reference: string = this.dependencies.regexGroups.text(
      groups,
      'reference',
      '',
    );
    const stats: Stats = await this.referenceStats(ctx, reference);
    return {
      value: this.dependencies.times.timeValue(stats, yLetter),
      xLetter,
      yLetter,
    };
  }

  /**
   * Asserts and reads metadata for one reference file.
   *
   * @param ctx The ctx input.
   * @param reference The reference input.
   * @returns The resulting value.
   */
  private async referenceStats(ctx: Ro<RunContext>, reference: string): Promise<Stats> {
    return await this.dependencies.metadata.referenceStats(
      ctx.sandbox,
      ctx.permission,
      reference,
    );
  }

  /**
   * Resolves an optional `-samefile` reference into device and inode ids.
   *
   * @param ctx The ctx input.
   * @param value The value input.
   * @param current The current input.
   * @returns The resulting value.
   */
  private async samefileFor(
    ctx: Ro<RunContext>,
    value: string | undefined,
    current: FindPatterns['samefile'],
  ): Promise<FindPatterns['samefile']> {
    if (typeof value === 'undefined') {
      return current;
    }
    const stats: Stats = await this.referenceStats(ctx, value);
    return {
      dev: this.dependencies.numbers.toNumber(stats.dev),
      ino: this.dependencies.numbers.toNumber(stats.ino),
    };
  }
}

/**
 * Collaborators required by the find reference resolver.
 */
interface ParseFindReferenceDependencies {
  readonly identity: Ro<FileIdentityResolver>;
  readonly metadata: Ro<FileMetadataReader>;
  readonly numbers: Ro<NumericStatConverter>;
  readonly regexGroups: Ro<NamedRegexGroups>;
  readonly times: Ro<MatchFindTime>;
}
