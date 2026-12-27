import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolMetadata } from './tee/tool-metadata.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { WcHandler } from './wc/wc-handler.js';
import type { WcInput } from './wc/wc-input.js';
import { WcSchema } from './wc/wc-schema.js';

/** Wc tool specification counting lines, words, bytes, characters, and max line length. */
export class WcTool implements ToolSpec<WcInput> {
  public readonly schema: TSchema = new WcSchema().build();

  private readonly handler: ToolHandler<WcInput> = new WcHandler();

  private readonly metadata: ToolMetadata = {
    description: 'Count lines, words, bytes, characters or maximum line length with Linux `wc` semantics '
      + '(`-l`, `-w`, `-c`, `-m`, `-L`).',
    mutates: false,
    name: 'wc',
    pipeable: 'sink',
  };

  public get description(): string {
    return this.metadata.description;
  }

  public get mutates(): boolean {
    return this.metadata.mutates;
  }

  public get name(): string {
    return this.metadata.name;
  }

  public get pipeable(): ToolSpec<WcInput>['pipeable'] {
    return this.metadata.pipeable;
  }

  /** Runs the wc handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<WcInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
