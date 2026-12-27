import { ONE } from '@/core/support/numbers/one.js';
import { ToolInputSchema } from '@/tools/shared/process/tool-input-schema.js';
import type { TSchema } from '@sinclair/typebox';

const MAX_STAGES = 50;

/** Schema provider for pipe input. */
export class PipeSchema extends ToolInputSchema {
  protected override fields(): Record<string, TSchema> {
    return {
      append: this.schemaBuilder.optional(
        this.schemaBuilder.boolean({ description: 'Append to output instead of overwriting, like `>> file`.' }),
      ),
      input: this.schemaBuilder.optional(
        this.schemaBuilder.string({ description: 'Initial stdin text when the first stage reads from stdin.' }),
      ),
      output: this.schemaBuilder.optional(
        this.schemaBuilder.string({ description: 'Write final stdout to this file, like `> file`.' }),
      ),
      stages: this.stagesSchema(),
    };
  }

  private stageSchema(): TSchema {
    return this.schemaBuilder.object(
      {
        args: this.schemaBuilder.optional(this.schemaBuilder.record('^(.*)$', this.schemaBuilder.unknown())),
        tool: this.schemaBuilder.string({
          description: 'Pipe stage tool name, e.g. cat, grep, sort.',
          minLength: ONE,
        }),
      },
      { additionalProperties: false },
    );
  }

  private stagesSchema(): TSchema {
    return this.schemaBuilder.array(
      this.stageSchema(),
      {
        maxItems: MAX_STAGES,
        minItems: ONE,
      },
    );
  }
}
