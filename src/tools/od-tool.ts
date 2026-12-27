import type { IO } from '@/core/contracts/io.js';
import { OdHandler } from './od/od-handler.js';
import type { OdInput } from './od/od-input.js';
import { OdSchema } from './od/od-schema.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolMetadata } from './tee/tool-metadata.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Od tool specification hex-dumping files or stdin. */
export class OdTool implements ToolSpec<OdInput> {
  public readonly schema: TSchema = new OdSchema().build();

  private readonly handler: ToolHandler<OdInput> = new OdHandler();

  private readonly metadata: ToolMetadata = {
    description: 'Hex dump files or stdin with offsets and an ASCII column '
      + '(`-j`, `-N`, `-w`).',
    mutates: false,
    name: 'od',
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

  public get pipeable(): ToolSpec<OdInput>['pipeable'] {
    return this.metadata.pipeable;
  }

  /** Runs the od handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<OdInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
