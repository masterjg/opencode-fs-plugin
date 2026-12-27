import { ONE } from '@/core/support/numbers/one.js';
import { ToolInputSchema } from '@/tools/shared/process/tool-input-schema.js';
import type { TSchema } from '@sinclair/typebox';

/** Schema provider for pgrep input. */
export class PgrepSchema extends ToolInputSchema {
  protected override fields(): Record<string, TSchema> {
    return {
      count: this.schemaBuilder.optional(
        this.schemaBuilder.boolean({ description: 'Print only the match count.' }),
      ),
      delimiter: this.schemaBuilder.optional(
        this.schemaBuilder.string({ description: 'Separator between pids. Default: newline.' }),
      ),
      full: this.schemaBuilder.optional(
        this.schemaBuilder.boolean({ description: 'Match the full command line instead of the name.' }),
      ),
      ignoreCase: this.schemaBuilder.optional(
        this.schemaBuilder.boolean({ description: 'Case-insensitive match.' }),
      ),
      newest: this.schemaBuilder.optional(
        this.schemaBuilder.boolean({ description: 'Return only the newest match.' }),
      ),
      oldest: this.schemaBuilder.optional(
        this.schemaBuilder.boolean({ description: 'Return only the oldest match.' }),
      ),
      pattern: this.schemaBuilder.string({
        description: 'Process name or command-line regex.',
        minLength: ONE,
      }),
      user: this.schemaBuilder.optional(
        this.schemaBuilder.string({ description: 'Only processes owned by this user name or uid.' }),
      ),
    };
  }
}
