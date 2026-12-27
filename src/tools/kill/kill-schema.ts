import { ONE } from '@/core/support/numbers/one.js';
import { ToolInputSchema } from '@/tools/shared/process/tool-input-schema.js';
import type { TSchema } from '@sinclair/typebox';
import { TWO } from '@/core/support/numbers/two.js';

/** Schema provider for kill input. */
export class KillSchema extends ToolInputSchema {
  protected override fields(): Record<string, TSchema> {
    return {
      dryRun: this.schemaBuilder.optional(
        this.schemaBuilder.boolean({ description: 'Report targets without signalling them.' }),
      ),
      pids: this.pidArray(),
      signal: this.signalSchema(),
    };
  }

  private pidArray(): TSchema {
    return this.schemaBuilder.array(
      this.schemaBuilder.integer({ minimum: TWO }),
      {
        description: 'Process ids to signal. Pid 0, 1, and negative groups are rejected.',
        minItems: ONE,
      },
    );
  }

  private signalSchema(): TSchema {
    return this.schemaBuilder.optional(
      this.schemaBuilder.union(
        [
          this.schemaBuilder.literal('CHLD'),
          this.schemaBuilder.literal('CONT'),
          this.schemaBuilder.literal('HUP'),
          this.schemaBuilder.literal('INT'),
          this.schemaBuilder.literal('KILL'),
          this.schemaBuilder.literal('QUIT'),
          this.schemaBuilder.literal('STOP'),
          this.schemaBuilder.literal('TERM'),
          this.schemaBuilder.literal('USR1'),
          this.schemaBuilder.literal('USR2'),
        ],
        { description: 'Signal name. Default: TERM.' },
      ),
    );
  }
}
