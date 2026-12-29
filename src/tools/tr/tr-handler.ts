import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { FactoryResultBuilder } from '@/core/text/factory-result-builder.js';
import { FsError } from '@/core/support/errors/fs-error.js';
import type { IO } from '@/core/contracts/io.js';
import { NamedRegexGroups } from '@/core/support/regex/named-regex-groups.js';
import { NewlineResultBuilder } from '@/core/text/newline-result-builder.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { TextLine } from '@/core/text/text-line.js';
import { TextToolHandler } from '@/core/text/text-tool-handler.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { TrInput } from './tr-input.js';

import { TrSetParser } from './tr-set-parser.js';

import { TrTextTranslator } from './tr-text-translator.js';
import { UnicodeTextUtilities } from '@/core/support/text/unicode-text-utilities.js';

/** Executes tr calls by translating or deleting characters per line. */
export class TrHandler extends TextToolHandler<TrInput> implements ToolHandler<TrInput> {
  private readonly results: FactoryResultBuilder = new NewlineResultBuilder(new BufferResultFactory());

  private readonly sets: TrSetParser = new TrSetParser();

  private readonly translator: TrTextTranslator = new TrTextTranslator(
    new UnicodeTextUtilities(new NamedRegexGroups()),
  );

  private static assertMode(input: Ro<TrInput>): void {
    if (
      typeof input.set2 === 'undefined'
      && !(input.delete ?? false)
      && !(input.squeeze ?? false)
    ) {
      throw new FsError('tr requires set2 unless delete or squeeze is set.', 'invalid');
    }
  }

  public async execute(
    ctx: Ro<RunContext>,
    input: Ro<TrInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    TrHandler.assertMode(input);
    const source: readonly string[] = input.complement ?? false
      ? this.sets.complement(this.sets.expand(input.set1))
      : this.sets.expand(input.set1);
    const replacement: readonly string[] = typeof input.set2 === 'undefined'
      ? []
      : this.sets.expand(input.set2);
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
