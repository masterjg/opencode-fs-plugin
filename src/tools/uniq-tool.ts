import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolMetadata } from './tee/tool-metadata.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';
import { UniqHandler } from './uniq/uniq-handler.js';
import type { UniqInput } from './uniq/uniq-input.js';
import { UniqSchema } from './uniq/uniq-schema.js';

/** Uniq tool specification filtering adjacent duplicate lines. */
export class UniqTool implements ToolSpec<UniqInput> {
  public readonly schema: TSchema = new UniqSchema().build();

  private readonly handler: ToolHandler<UniqInput> = new UniqHandler();

  private readonly metadata: ToolMetadata = {
    description: 'Filter adjacent duplicate lines with Linux `uniq` semantics '
      + '(`-c`, `-d`, `-u`, `-i`, `-f`, `-s`).',
    mutates: false,
    name: 'uniq',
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

  public get pipeable(): ToolSpec<UniqInput>['pipeable'] {
    return this.metadata.pipeable;
  }

  /** Runs the uniq handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<UniqInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
