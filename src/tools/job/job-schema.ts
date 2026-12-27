import { ONE } from '@/core/support/numbers/one.js';
import { ToolInputSchema } from '@/tools/shared/process/tool-input-schema.js';
import type { TSchema } from '@sinclair/typebox';

const MAX_WAIT_MS = 600000;

/** Schema provider for background job control input. */
export class JobSchema extends ToolInputSchema {
  protected override fields(): Record<string, TSchema> {
    return {
      cancel: this.schemaBuilder.optional(
        this.schemaBuilder.boolean({ description: 'Abort a running job.' }),
      ),
      id: this.schemaBuilder.optional(this.schemaBuilder.string({ description: 'Background job id.' })),
      list: this.schemaBuilder.optional(
        this.schemaBuilder.boolean({ description: 'List all jobs, newest first.' }),
      ),
      timeoutMs: this.schemaBuilder.optional(
        this.schemaBuilder.integer({
          description: 'Maximum wait in milliseconds. Default 600000.',
          maximum: MAX_WAIT_MS,
          minimum: ONE,
        }),
      ),
      wait: this.schemaBuilder.optional(
        this.schemaBuilder.boolean({ description: 'Wait for the job to finish.' }),
      ),
    };
  }
}
