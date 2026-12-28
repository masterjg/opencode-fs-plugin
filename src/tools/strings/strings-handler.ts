import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ExtractStrings } from './extract-strings.js';
import { FOUR } from '@/core/support/numbers/four.js';
import type { InputTarget } from '@/core/sandbox/input-target.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { StringExtractor } from './string-extractor.js';
import type { StringsInput } from './strings-input.js';
import { TextToolHandler } from '@/core/text/text-tool-handler.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Executes strings requests over files or stdin. */
export class StringsHandler extends TextToolHandler<StringsInput> implements ToolHandler<StringsInput> {
  /** Executes one strings request and joins extracted runs. */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<StringsInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    const extractor: StringExtractor = new ExtractStrings();
    const results: BufferResultFactory = new BufferResultFactory();
    const targets: InputTarget[] = await this.inputs.resolver.resolve(ctx, input.paths ?? []);
    const minLength: number = input.minLength ?? FOUR;
    if (targets.length === ZERO) {
      return results.text(
        extractor.extract(await this.readStandardInput(io), minLength),
        { files: ZERO },
      );
    }
    const chunks: string[] = await ctx.tasks.map({
      items: targets,
      mapper: async (target: InputTarget): Promise<string> => extractor.extract(
        await this.readTargetBuffer(target),
        minLength,
      ),
      signal: ctx.signal,
    });
    return results.text(chunks.join(''), { files: targets.length });
  }
}
