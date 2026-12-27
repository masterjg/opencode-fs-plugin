import { ONE } from '@/core/support/numbers/one.js';
import { ToolInputSchema } from '@/tools/shared/process/tool-input-schema.js';
import type { TSchema } from '@sinclair/typebox';

/** Schema provider for ps input. */
export class PsSchema extends ToolInputSchema {
  protected override fields(): Record<string, TSchema> {
    return {
      ...this.outputFields(),
      ...this.selectionFields(),
    };
  }

  private outputFields(): Record<string, TSchema> {
    return {
      command: this.schemaBuilder.optional(
        this.schemaBuilder.string({ description: 'Only processes whose command line matches this regex.' }),
      ),
      format: this.schemaBuilder.optional(
        this.schemaBuilder.union(
          [this.schemaBuilder.literal('table'), this.schemaBuilder.literal('json')],
          { description: 'Output format. Default: table.' },
        ),
      ),
      limit: this.schemaBuilder.optional(
        this.schemaBuilder.integer({ description: 'Maximum rows.', minimum: ONE }),
      ),
      noHeader: this.schemaBuilder.optional(this.schemaBuilder.boolean({ description: 'Omit the header row.' })),
    };
  }

  private selectionFields(): Record<string, TSchema> {
    return {
      pids: this.schemaBuilder.optional(
        this.schemaBuilder.array(
          this.schemaBuilder.integer({ minimum: ONE }),
          { description: 'Only these process ids.' },
        ),
      ),
      sortBy: this.schemaBuilder.optional(
        this.schemaBuilder.union(
          [
            this.schemaBuilder.literal('pid'),
            this.schemaBuilder.literal('rss'),
            this.schemaBuilder.literal('start'),
          ],
          { description: 'Sort key. Default: pid.' },
        ),
      ),
      user: this.schemaBuilder.optional(
        this.schemaBuilder.string({ description: 'Only processes owned by this user name or uid.' }),
      ),
    };
  }
}
