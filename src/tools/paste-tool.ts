import type { IO } from '@/core/contracts/io.js';
import { PasteHandler } from './paste/paste-handler.js';
import type { PasteInput } from './paste/paste-input.js';
import { PasteSchema } from './paste/paste-schema.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolMetadata } from './tee/tool-metadata.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Paste tool specification merging input files line by line. */
export class PasteTool implements ToolSpec<PasteInput> {
  public readonly schema: TSchema = new PasteSchema().build();

  private readonly handler: ToolHandler<PasteInput> = new PasteHandler();

  private readonly metadata: ToolMetadata = {
    description: 'Merge input files line by line with a delimiter cycle (`-d`, `-s`).',
    mutates: false,
    name: 'paste',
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

  public get pipeable(): ToolSpec<PasteInput>['pipeable'] {
    return this.metadata.pipeable;
  }

  /** Runs the paste handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<PasteInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
