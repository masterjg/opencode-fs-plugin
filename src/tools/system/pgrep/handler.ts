import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { EtcPasswdUserDirectory } from '@/core/process/etc-passwd-user-directory.js';
import { ExitCodes } from '@/core/exit-codes.js';
import { FsError } from '@/core/errors/fs-error.js';
import { NO_VALUE } from '@/core/no-value.js';
import type { Input as PgrepInput } from '@/tools/system/pgrep/input.js';
import type { MatchOptions as PgrepMatchOptions } from '@/tools/system/pgrep/match-options.js';
import { ProcessMatcher as PgrepProcessMatcher } from '@/tools/system/pgrep/process-matcher.js';
import type { ProcessInfo } from '@/core/process/process-info.js';
import { ProcessLister as ProcProcessLister } from '@/core/process/proc/process-lister.js';
import { ProcessReader as ProcProcessReader } from '@/core/process/proc/process-reader.js';
import { StatLineParser as ProcStatLineParser } from '@/core/process/proc/stat-line-parser.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { ValidatedPatternCompiler } from '@/tools/search/grep/criteria/validated-pattern-compiler.js';

const DEFAULT_DELIMITER = '\n';

const ORDERING_MESSAGE = 'newest and oldest are mutually exclusive.';

/**
 * Executes pgrep matching, ordering, and output formatting.
 */
export class Handler implements ToolHandler<PgrepInput> {
  private readonly compiler: ValidatedPatternCompiler = new ValidatedPatternCompiler();

  private readonly matcher: PgrepProcessMatcher = new PgrepProcessMatcher();

  private readonly orderingMessage: string = ORDERING_MESSAGE;

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Renders matched process ids with the requested delimiter.
   *
   * @param matches The matches input.
   * @param delimiter The delimiter input.
   * @returns The resulting value.
   */
  private static matchText(matches: readonly ProcessInfo[], delimiter: string): string {
    if (matches.length === CollectionSizes.empty) {
      return '';
    }
    return `${matches.map((row: ProcessInfo): number => row.pid).join(delimiter)}${delimiter}`;
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async execute(ctx: Ro<RunContext>, input: Ro<PgrepInput>): Promise<ToolResult> {
    await ctx.permission.assertTrusted([input.pattern]);
    const options: PgrepMatchOptions = await this.matchOptions(ctx, input);
    const lister = new ProcProcessLister(
      ctx.runtime,
      new ProcProcessReader(ctx.runtime, new ProcStatLineParser()),
    );
    const found: ProcessInfo[] = await lister.list(ctx.concurrency, ctx.signal);
    const matches: ProcessInfo[] = this.matcher.match(found, options);
    if (input.count ?? false) {
      return this.results.text(`${String(matches.length)}\n`, { matched: matches.length });
    }
    return this.results.text(
      Handler.matchText(matches, input.delimiter ?? DEFAULT_DELIMITER),
      { matched: matches.length },
      matches.length > CollectionSizes.empty ? ExitCodes.success : ExitCodes.failure,
    );
  }

  /**
   * Asserts the ordering.
   *
   * @param input The input argument.
   */
  private assertOrdering(input: Ro<PgrepInput>): void {
    if ((input.newest ?? false) && (input.oldest ?? false)) {
      throw new FsError(this.orderingMessage, 'invalid');
    }
  }

  /**
   * Matches the options.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  private async matchOptions(ctx: Ro<RunContext>, input: Ro<PgrepInput>): Promise<PgrepMatchOptions> {
    this.assertOrdering(input);
    const regex: RegExp = this.compiler.compile(input.pattern, input.ignoreCase ?? false ? 'i' : '');
    const users: EtcPasswdUserDirectory = new EtcPasswdUserDirectory(ctx.runtime);
    const uid: number | undefined = typeof input.user === 'undefined' ? NO_VALUE : await users.uidFor(input.user);
    return {
      full: input.full ?? false,
      newest: input.newest ?? false,
      oldest: input.oldest ?? false,
      regex,
      uid,
    };
  }
}
