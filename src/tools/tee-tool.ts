import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { TeeHandler } from './tee/tee-handler.js';
import type { TeeInput } from './tee/tee-input.js';
import { TeeSchema } from './tee/tee-schema.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolMetadata } from './tee/tool-metadata.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Tee tool specification copying input to files and stdout. */
export class TeeTool implements ToolSpec<TeeInput> {
  public readonly schema: TSchema = new TeeSchema().build();

  private readonly handler: ToolHandler<TeeInput> = new TeeHandler();

  private readonly metadata: ToolMetadata = {
    description: 'Copy stdin to one or more files and stdout with Linux `tee` semantics (`-a`). '
      + 'Use `content` when calling it outside a pipe.',
    mutates: true,
    name: 'tee',
    pipeable: 'filter',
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

  public get pipeable(): ToolSpec<TeeInput>['pipeable'] {
    return this.metadata.pipeable;
  }

  /** Runs the tee handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<TeeInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
