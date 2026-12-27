import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { StringsHandler } from './strings/strings-handler.js';
import type { StringsInput } from './strings/strings-input.js';
import { StringsSchema } from './strings/strings-schema.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolMetadata } from './tee/tool-metadata.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Strings tool specification extracting printable ASCII runs. */
export class StringsTool implements ToolSpec<StringsInput> {
  public readonly schema: TSchema = new StringsSchema().build();

  private readonly handler: ToolHandler<StringsInput> = new StringsHandler();

  private readonly metadata: ToolMetadata = {
    description: 'Extract printable ASCII runs from binary files or stdin '
      + '(`-n` minimum length).',
    mutates: false,
    name: 'strings',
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

  public get pipeable(): ToolSpec<StringsInput>['pipeable'] {
    return this.metadata.pipeable;
  }

  /** Runs the strings handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<StringsInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
