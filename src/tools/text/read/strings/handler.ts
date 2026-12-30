import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ExtractStrings } from '@/tools/text/read/strings/extract-strings.js';
import type { InputTarget } from '@/core/sandbox/targets/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Input as StringsInput } from '@/tools/text/read/strings/input.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const DEFAULT_MIN_LENGTH = 4;

/**
 * Executes strings requests over files or stdin.
 */
export class Handler extends TextToolHandler<StringsInput> implements ToolHandler<StringsInput> {
  /**
   * Executes one strings request and joins extracted runs.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<StringsInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const extractor: ExtractStrings = new ExtractStrings();
    const results: BufferResultFactory = new BufferResultFactory();
    const targets: InputTarget[] = await this.inputs.resolver.resolve(ctx, input.paths ?? []);
    const minLength: number = input.minLength ?? DEFAULT_MIN_LENGTH;
    if (targets.length === CollectionSizes.empty) {
      return results.text(
        extractor.extract(await this.readStandardInput(io), minLength),
        { files: CollectionSizes.empty },
      );
    }
    const chunks: string[] = await ctx.tasks.map({
      items: targets,

      /**
       * Handles the mapper operation.
       *
       * @param target The target input.
       * @returns The resulting value.
       */
      mapper: async (target: InputTarget): Promise<string> => extractor.extract(
        await this.readTargetBuffer(target),
        minLength,
      ),
      signal: ctx.signal,
    });
    return results.text(chunks.join(''), { files: targets.length });
  }
}
