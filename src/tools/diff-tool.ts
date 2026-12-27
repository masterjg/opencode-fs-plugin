import { DiffHandler } from './diff/diff-handler.js';
import type { DiffInput } from './diff/diff-input.js';
import { DiffSchema } from './diff/diff-schema.js';
import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolMetadata } from './tee/tool-metadata.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Diff tool specification comparing files or directories. */
export class DiffTool implements ToolSpec<DiffInput> {
  public readonly schema: TSchema = new DiffSchema().build();

  private readonly handler: ToolHandler<DiffInput> = new DiffHandler();

  private readonly metadata: ToolMetadata = {
    description: 'Compare files or directories with common `diff` semantics '
      + '(`-u`, `-q`, `-r`, `-w`, `-i`, `-U`, `--exclude`). Differences return exit code 1.',
    mutates: false,
    name: 'diff',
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

  public get pipeable(): ToolSpec<DiffInput>['pipeable'] {
    return this.metadata.pipeable;
  }

  /** Runs the diff handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<DiffInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
