import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { ShufHandler } from './shuf/shuf-handler.js';
import type { ShufInput } from './shuf/shuf-input.js';
import { ShufSchema } from './shuf/shuf-schema.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolMetadata } from './tee/tool-metadata.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Shuf tool specification shuffling lines or NUL-separated records. */
export class ShufTool implements ToolSpec<ShufInput> {
  public readonly schema: TSchema = new ShufSchema().build();

  private readonly handler: ToolHandler<ShufInput> = new ShufHandler();

  private readonly metadata: ToolMetadata = {
    description: 'Shuffle lines or NUL-separated records from files or stdin (`-n`, `-z`).',
    mutates: false,
    name: 'shuf',
    pipeable: 'source',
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

  public get pipeable(): ToolSpec<ShufInput>['pipeable'] {
    return this.metadata.pipeable;
  }

  /** Runs the shuf handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<ShufInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
