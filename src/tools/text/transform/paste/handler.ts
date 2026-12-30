import { BlockResultBuilder } from '@/core/text/block-result-builder.js';
import type { Buf } from '@/core/readonly/buf.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import type { FactoryResultBuilder } from '@/core/text/factory-result-builder.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import { JoinPasteLines } from '@/tools/text/transform/paste/join-paste-lines.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import type { Input as PasteInput } from '@/tools/text/transform/paste/input.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

const DEFAULT_DELIMITER = '\t';

/**
 * Executes paste requests by reading tables and joining their rows.
 */
export class Handler extends TextToolHandler<PasteInput> implements ToolHandler<PasteInput> {
  private readonly delimiter: string = DEFAULT_DELIMITER;

  private readonly joiner: JoinPasteLines = new JoinPasteLines();

  private readonly results: BufferResultFactory = new BufferResultFactory();

  private readonly textUtilities: UnicodeTextUtilities = new UnicodeTextUtilities(new NamedRegexGroups());

  /**
   * Executes one paste request and returns joined rows.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<PasteInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const targets: InputTarget[] = await this.inputs.resolver.resolve(ctx, input.paths ?? []);
    const tables: string[][] = await this.readTables(
      ctx,
      targets,
      io,
    );
    const delimiters: string = typeof input.delimiters === 'undefined'
      || input.delimiters.length === CollectionSizes.empty
      ? this.delimiter
      : input.delimiters;
    const rows: string[] = this.joiner.buildRows(
      tables,
      delimiters,
      input.serial ?? false,
    );
    const builder: FactoryResultBuilder = new BlockResultBuilder(this.results);
    return builder.build(rows, { rows: rows.length });
  }

  /**
   * Reads the tables.
   *
   * @param ctx The ctx input.
   * @param targets The targets input.
   * @param io The io input.
   * @returns The resulting value.
   */
  private async readTables(
    ctx: Ro<RunContext>,
    targets: readonly InputTarget[],
    io: Ro<IO>,
  ): Promise<string[][]> {
    if (targets.length === CollectionSizes.empty) {
      const data: Buf = await this.readStandardInput(io);
      return [this.textUtilities.splitLines(data.toString('utf8'))];
    }
    return await ctx.tasks.map({
      items: targets,

      /**
       * Handles the mapper operation.
       *
       * @param target The target input.
       * @returns The resulting value.
       */
      mapper: async (target: InputTarget): Promise<string[]> => {
        const data: Buf = await this.readTargetBuffer(target);
        return this.textUtilities.splitLines(data.toString('utf8'));
      },
      signal: ctx.signal,
    });
  }
}
