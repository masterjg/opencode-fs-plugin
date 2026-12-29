import type { AnyTool } from '@/core/contracts/any-tool.js';
import type { Buf } from '@/core/support/readonly/buf.js';
import { BufferedStreamReader } from '@/core/runtime/stream/buffered-stream-reader.js';
import { CollectionSizes } from '@/core/support/collection-sizes.js';
import { ErrnoErrorNormalizer } from '@/core/support/errors/errno-error-normalizer.js';
import { ExitCodes } from '@/core/support/exit-codes.js';
import { FsAbortSignalChecker } from '@/core/fs/traversal/fs-abort-signal-checker.js';
import type { Input as PipeStageInput } from '@/tools/system/pipe/stage/input.js';
import type { Outcome as PipeStageOutcome } from '@/tools/system/pipe/stage/outcome.js';
import type { Summary as PipeStageSummary } from '@/tools/system/pipe/stage/summary.js';
import { ToolResolver as PipeStageToolResolver } from '@/tools/system/pipe/stage/tool-resolver.js';
import type { ToolRegistry as PipeToolRegistry } from '@/tools/system/pipe/tool-registry.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { SchemaParser } from '@/core/contracts/schema-parser.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { TypeBoxSchemaParser } from '@/core/schema/type-box-schema-parser.js';

/** Executes one pipe stage by parsing its arguments and running the tool. */
export class Executor {
  private readonly aborts: FsAbortSignalChecker = new FsAbortSignalChecker();

  private readonly catalog: PipeToolRegistry;

  private readonly parser: SchemaParser = new TypeBoxSchemaParser();

  private readonly reader: BufferedStreamReader = new BufferedStreamReader(new ErrnoErrorNormalizer());

  private readonly resolver: PipeStageToolResolver = new PipeStageToolResolver();

  public constructor(catalog: PipeToolRegistry) {
    this.catalog = catalog;
  }

  private static stageContext(ctx: Ro<RunContext>, tool: Ro<AnyTool>): Ro<RunContext> {
    return {
      ...ctx,
      permission: ctx.permissionFor(`fs_${tool.name}`),
    };
  }

  private static summary(tool: string, data: Buf | undefined, result: Ro<ToolResult>): PipeStageSummary {
    return {
      bytesIn: typeof data === 'undefined' ? CollectionSizes.empty : data.length,
      bytesOut: result.stdout.length,
      exitCode: result.exitCode ?? ExitCodes.success,
      tool,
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
    const stageContext: Ro<RunContext> = Executor.stageContext(ctx, tool);
    const result: ToolResult = await tool.run(
      stageContext,
      parsed,
      io,
    );
    return {
      stdout: result.stdout,
      summary: Executor.summary(
        stage.tool,
        data,
        result,
      ),
    };
  }
}
