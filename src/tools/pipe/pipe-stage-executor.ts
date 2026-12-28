import type { AnyTool } from '@/core/contracts/any-tool.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { PipeCatalog } from '@/core/execution/pipe-catalog.js';
import type { PipeStageExecuting } from '@/tools/pipe/pipe-stage-executing.js';
import type { PipeStageInput } from '@/tools/pipe/pipe-stage-input.js';
import type { PipeStageOutcome } from '@/tools/pipe/pipe-stage-outcome.js';
import type { PipeStageResolver } from '@/tools/pipe/pipe-stage-resolver.js';
import type { PipeStageSummary } from '@/tools/pipe/pipe-stage-summary.js';
import { PipeStageToolResolver } from '@/tools/pipe/pipe-stage-tool-resolver.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SchemaParser } from '@/core/contracts/schema-parser.js';
import type { StreamReader } from '@/core/runtime/stream/stream-reader.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { TypeBoxSchemaParser } from '@/core/schema/type-box-schema-parser.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Executes one pipe stage by parsing its arguments and running the tool. */
export class PipeStageExecutor implements PipeStageExecuting {
  private readonly aborts: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly catalog: Ro<PipeCatalog>;

  private readonly parser: SchemaParser = new TypeBoxSchemaParser();

  private readonly reader: StreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  private readonly resolver: PipeStageResolver = new PipeStageToolResolver();

  private readonly zero: number = ZERO;

  public constructor(catalog: Ro<PipeCatalog>) {
    this.catalog = catalog;
  }

  private static stageContext(ctx: Ro<RunContext>, tool: Ro<AnyTool>): Ro<RunContext> {
    return {
      ...ctx,
      permission: ctx.permissionFor(`fs_${tool.name}`),
    };
  }

  public async execute(
    ctx: Ro<RunContext>,
    stage: Ro<PipeStageInput>,
    data: Buf | undefined,
  ): Promise<PipeStageOutcome> {
    this.aborts.check(ctx.signal);
    const tool: Ro<AnyTool> = this.resolver.resolve(this.catalog, stage.tool);
    const parsed: never = this.parser.parse<never>(
      tool.schema,
      stage.args ?? {},
      `${stage.tool} arguments`,
    );
    const io = typeof data === 'undefined'
      ? { piped: true }
      : { piped: true, stdin: this.reader.singleChunk(data) };
    const stageContext: Ro<RunContext> = PipeStageExecutor.stageContext(ctx, tool);
    const result: ToolResult = await tool.run(
      stageContext,
      parsed,
      io,
    );
    return {
      stdout: result.stdout,
      summary: this.summary(
        stage.tool,
        data,
        result,
      ),
    };
  }

  private summary(tool: string, data: Buf | undefined, result: Ro<ToolResult>): PipeStageSummary {
    return {
      bytesIn: typeof data === 'undefined' ? this.zero : data.length,
      bytesOut: result.stdout.length,
      exitCode: result.exitCode ?? this.zero,
      tool,
    };
  }
}
