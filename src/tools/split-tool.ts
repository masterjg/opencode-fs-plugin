import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SplitHandler } from './split/split-handler.js';
import type { SplitInput } from './split/split-input.js';
import { SplitSchema } from './split/split-schema.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolMetadata } from './tee/tool-metadata.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Split tool specification splitting input into line or byte chunks. */
export class SplitTool implements ToolSpec<SplitInput> {
  public readonly schema: TSchema = new SplitSchema().build();

  private readonly handler: ToolHandler<SplitInput> = new SplitHandler();

  private readonly metadata: ToolMetadata = {
    description: 'Split a file into line or byte chunks with alphabetic or numeric suffixes '
      + '(`-l`, `-b`, `-a`, `-d`).',
    mutates: true,
    name: 'split',
    pipeable: false,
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

  public get pipeable(): ToolSpec<SplitInput>['pipeable'] {
    return this.metadata.pipeable;
  }

  /** Runs the split handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<SplitInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
