import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { EtcPasswdUserDirectory } from '@/tools/shared/process/user-directory.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import { NO_VALUE } from '@/core/support/absent/no-value.js';
import { ONE } from '@/core/support/numbers/one.js';
import type { PgrepInput } from '@/tools/pgrep/pgrep-input.js';
import type { PgrepMatcher } from '@/tools/pgrep/pgrep-matcher.js';
import type { PgrepMatchOptions } from '@/tools/pgrep/pgrep-options.js';
import { PgrepProcessMatcher } from '@/tools/pgrep/match-pgrep-process.js';
import type { ProcessInfo } from '@/tools/shared/process/process-info.js';
import { ProcProcessLister } from '@/tools/shared/process/list-proc-processes.js';
import { ProcProcessReader } from '@/tools/shared/process/read-proc-process.js';
import { ProcStatLineParser } from '@/tools/shared/process/parse-proc-stat.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const DEFAULT_DELIMITER = '\n';
const ORDERING_MESSAGE = 'newest and oldest are mutually exclusive.';

/** Executes pgrep matching, ordering, and output formatting. */
export class PgrepHandler implements ToolHandler<PgrepInput> {
  private readonly errors: Ro<ErrnoErrorNormalizer> = new ErrnoErrorNormalizer();

  private readonly matcher: PgrepMatcher = new PgrepProcessMatcher();

  private readonly orderingMessage: string = ORDERING_MESSAGE;

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly zero: number = ZERO;

  public async execute(ctx: Ro<RunContext>, input: Ro<PgrepInput>): Promise<ToolResult> {
    await ctx.permission.assertTrusted([input.pattern]);
    const options: PgrepMatchOptions = await this.matchOptions(ctx, input);
    const reader = new ProcProcessReader(ctx.runtime, new ProcStatLineParser());
    const lister = new ProcProcessLister(ctx.runtime, reader);
    const found: ProcessInfo[] = await lister.list(ctx.concurrency, ctx.signal);
    const matches: ProcessInfo[] = this.matcher.match(found, options);
    if (input.count ?? false) {
      return this.results.text(`${String(matches.length)}\n`, { matched: matches.length });
    }
    return this.results.text(
      this.matchText(matches, input.delimiter ?? DEFAULT_DELIMITER),
      { matched: matches.length },
      matches.length > this.zero ? ZERO : ONE,
    );
  }

  private assertOrdering(input: Ro<PgrepInput>): void {
    if ((input.newest ?? false) && (input.oldest ?? false)) {
      throw new FsError(this.orderingMessage, 'invalid');
    }
  }

  private compile(pattern: string, ignoreCase: boolean): RegExp {
    try {
      return new RegExp(pattern, ignoreCase ? 'i' : '');
    } catch (error: unknown) {
      throw new FsError(`Invalid pattern: ${this.errors.message(error)}`, 'invalid');
    }
  }

  private async matchOptions(ctx: Ro<RunContext>, input: Ro<PgrepInput>): Promise<PgrepMatchOptions> {
    this.assertOrdering(input);
    const regex: RegExp = this.compile(input.pattern, input.ignoreCase ?? false);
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

  private matchText(matches: readonly ProcessInfo[], delimiter: string): string {
    if (matches.length === this.zero) {
      return '';
    }
    return `${matches.map((row: ProcessInfo): number => row.pid).join(delimiter)}${delimiter}`;
  }
}
