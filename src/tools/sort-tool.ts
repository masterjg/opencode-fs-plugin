import type { IO } from '@/core/contracts/io.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import { SortHandler } from './sort/sort-handler.js';
import type { SortInput } from './sort/sort-input.js';
import { SortSchema } from './sort/sort-schema.js';
import type { ToolHandler } from '@/core/contracts/tool-handler.js';
import type { ToolMetadata } from './tee/tool-metadata.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { ToolSpec } from '@/core/contracts/tool-spec.js';
import type { TSchema } from '@sinclair/typebox';

/** Sort tool specification ordering records with GNU sort semantics. */
export class SortTool implements ToolSpec<SortInput> {
  public readonly schema: TSchema = new SortSchema().build();

  private readonly handler: ToolHandler<SortInput> = new SortHandler();

  private readonly metadata: ToolMetadata = {
    description: 'Sort records with Linux `sort` semantics (`-n`, `-g`, `-h`, `-V`, `-r`, `-u`, `-f`, `-d`, `-i`, '
      + '`-b`, `-s`, `-c`, `-C`, `-z`, `-k` key ranges, `-t`).',
    mutates: false,
    name: 'sort',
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

  public get pipeable(): ToolSpec<SortInput>['pipeable'] {
    return this.metadata.pipeable;
  }

  /** Runs the sort handler with validated input. */
  public async run(
    ctx: Ro<RunContext>,
    input: Ro<SortInput>,
    io: Ro<IO>,
  ): Promise<ToolResult> {
    return await this.handler.execute(
      ctx,
      input,
      io,
    );
  }
}
