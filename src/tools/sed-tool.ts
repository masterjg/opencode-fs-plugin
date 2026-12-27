import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SedHandler } from './sed/sed-handler.js';
import type { SedInput } from './sed/sed-input.js';
import { SedSchema } from './sed/sed-schema.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolMetadata } from './tee/tool-metadata.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Sed tool specification applying substitution expressions. */
export class SedTool implements ToolSpec<SedInput> {
  public readonly schema: TSchema = new SedSchema().build();

  private readonly handler: ToolHandler<SedInput> = new SedHandler();

  private readonly metadata: ToolMetadata = {
    description: 'Apply `s/pattern/replacement/flags` substitutions with Linux `sed` semantics for the common '
      + 'substitution form (`-e`, `-i`, `-E`, `-n`). Full sed command language is not supported.',
    mutates: false,
    name: 'sed',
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

  public get pipeable(): ToolSpec<SedInput>['pipeable'] {
    return this.metadata.pipeable;
  }

  /** Runs the sed handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<SedInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
