import { CommHandler } from './comm/comm-handler.js';
import type { CommInput } from './comm/comm-input.js';
import { CommSchema } from './comm/comm-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolMetadata } from './tee/tool-metadata.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Comm tool specification comparing two sorted files column by column. */
export class CommTool implements ToolSpec<CommInput> {
  public readonly schema: TSchema = new CommSchema().build();

  private readonly handler: ToolHandler<CommInput> = new CommHandler();

  private readonly metadata: ToolMetadata = {
    description: 'Compare two sorted files column by column '
      + '(`-1`, `-2`, `-3`, `--output-delimiter`).',
    mutates: false,
    name: 'comm',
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

  public get pipeable(): ToolSpec<CommInput>['pipeable'] {
    return this.metadata.pipeable;
  }

  /** Runs the comm handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<CommInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
