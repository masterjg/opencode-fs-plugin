import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { FactoryResultBuilder } from '@/core/text/factory-result-builder.js';
import { FsError } from '@/core/errors/fs-error.js';
import type { IO } from '@/core/contracts/io.js';
import { NamedRegexGroups } from '@/core/regex/named-regex-groups.js';
import { NewlineResultBuilder } from '@/core/text/newline-result-builder.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Line as TextLine } from '@/core/text/line/line.js';
import { ToolHandler as TextToolHandler } from '@/core/text/tool-handler.js';
import type { Handler as ToolHandler } from '@/core/contracts/tool/handler.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Input as TrInput } from '@/tools/text/transform/tr/input.js';
import { SetParser as TrSetParser } from '@/tools/text/transform/tr/set-parser.js';
import { TextTranslator as TrTextTranslator } from '@/tools/text/transform/tr/text-translator.js';
import { UnicodeTextUtilities } from '@/core/unicode-text-utilities.js';

/**
 * Executes tr calls by translating or deleting characters per line.
 */
export class Handler extends TextToolHandler<TrInput> implements ToolHandler<TrInput> {
  private readonly results: FactoryResultBuilder = new NewlineResultBuilder(new BufferResultFactory());

  private readonly sets: TrSetParser = new TrSetParser();

  private readonly translator: TrTextTranslator = new TrTextTranslator(
    new UnicodeTextUtilities(new NamedRegexGroups()),
  );

  /**
   * Asserts the mode.
   *
   * @param input The input argument.
   */
  private static assertMode(input: Ro<TrInput>): void {
    if (
      typeof input.set2 === 'undefined'
      && !(input.delete ?? false)
      && !(input.squeeze ?? false)
    ) {
      throw new FsError('tr requires set2 unless delete or squeeze is set.', 'invalid');
    }
  }

  /**
   * Executes the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @param io The io input.
   * @returns The resulting value.
   */
  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<TrInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    Handler.assertMode(input);
    const source: readonly string[] = input.complement ?? false
      ? this.sets.complement(this.sets.expand(input.set1))
      : this.sets.expand(input.set1);
    const replacement: readonly string[] = typeof input.set2 === 'undefined'
      ? []
      : this.sets.expand(input.set2);

    /**
     * Renders the configured value.
     *
     * @param line The line input.
     * @returns The resulting value.
     */
    const render = (line: Ro<TextLine>): string => this.translator.translate(
      line.text,
      source,
      replacement,
      input,
    );
    const rows: string[] = await this.mapLines(
      ctx,
      { input, io },
      render,
    );
    return this.results.build(rows);
  }
}
