import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { DfInput } from '@/tools/df/df-input.js';
import { DfRowFormatter } from '@/tools/df/df-row-formatter.js';
import { DfSizeFormatter } from '@/tools/df/df-size-formatter.js';
import type { DfTableFormatter } from '@/tools/df/df-table-formatter.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ErrorMappingFsCallRunner } from '@/core/fs/paths/error-mapping-fs-call-runner.js';
import type { FsCallRunner } from '@/core/fs/paths/fs-call-runner.js';
import type { InputTarget } from '@/core/sandbox/input-target.js';
import { PermissionCheckingReadTargetResolver } from '@/core/sandbox/permission-checking-read-target-resolver.js';
import type { ReadTargetResolver } from '@/core/sandbox/read-target-resolver.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StatsFs } from 'node:fs';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

const ACCESS_FALLBACK = 'access';
const DEFAULT_PATH = '.';

/** Executes df requests by resolving targets, reading statfs, and formatting rows. */
export class DfHandler implements ToolHandler<DfInput> {
  private readonly formatter: DfTableFormatter;

  private readonly resolver: ReadTargetResolver = new PermissionCheckingReadTargetResolver();

  private readonly results: ResultFactory = new BufferResultFactory();

  private readonly runner: FsCallRunner;

  /** Creates the df formatter and error-mapping runner. */
  public constructor() {
    const errors = new ErrnoErrorNormalizer();
    this.formatter = new DfRowFormatter(new DfSizeFormatter());
    this.runner = new ErrorMappingFsCallRunner(errors);
  }

  /** Executes one df request and returns newline-terminated table rows. */
  public async execute(ctx: Ro<RunContext>, input: Ro<DfInput>): Promise<ToolResult> {
    const paths: readonly string[] = input.paths ?? [DEFAULT_PATH];
    const targets: InputTarget[] = await this.resolver.resolve(ctx, paths);
    const rows: string[] = [this.formatter.header(input)];
    const formatted: string[] = await ctx.tasks.map({
      items: targets,
      mapper: async (target: Ro<InputTarget>): Promise<string> => await this.row(
        ctx,
        target,
        input,
      ),
      signal: ctx.signal,
    });
    rows.push(...formatted);
    return this.results.text(
      `${rows.join('\n')}\n`,
      { paths },
      ZERO,
    );
  }

  /** Reads statfs for one target and formats its row. */
  private async row(ctx: Ro<RunContext>, target: Ro<InputTarget>, input: Ro<DfInput>): Promise<string> {
    const stats: StatsFs = await this.runner.run(
      async (): Promise<StatsFs> => await ctx.runtime.fs.statfs(target.full),
      ACCESS_FALLBACK,
    );
    return this.formatter.row(
      target.requested,
      stats,
      input,
    );
  }
}
