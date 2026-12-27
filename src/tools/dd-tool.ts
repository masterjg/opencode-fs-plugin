import { DdHandler } from './dd/dd-handler.js';
import type { DdInput } from './dd/dd-input.js';
import { DdSchema } from './dd/dd-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolMetadata } from './tee/tool-metadata.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Dd tool specification copying bytes with block, count, skip, and seek options. */
export class DdTool implements ToolSpec<DdInput> {
  public readonly schema: TSchema = new DdSchema().build();

  private readonly handler: ToolHandler<DdInput> = new DdHandler();

  private readonly metadata: ToolMetadata = {
    description: 'Copy bytes with block size, count, skip and seek '
      + '(`bs=`, `count=`, `skip=`, `seek=`, `status=`).',
    mutates: true,
    name: 'dd',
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

  public get pipeable(): ToolSpec<DdInput>['pipeable'] {
    return this.metadata.pipeable;
  }

  /** Runs the dd handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<DdInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
