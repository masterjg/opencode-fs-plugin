import { ONE } from '@/core/support/numbers/one.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import { SIXTY } from '@/core/support/numbers/sixty.js';
import { TEN } from '@/core/support/numbers/ten.js';
import { THOUSAND } from '@/core/support/numbers/thousand.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

const MIN_TIMEOUT_MS: number = TEN * TEN;
const MAX_TIMEOUT_MS: number = SIXTY * THOUSAND * TEN;
const ENV_KEY_PATTERN = '^[\\s\\S]*$';

/** Schema definition for the `command` tool. */
export class CommandSchema implements SchemaProvider {
  public readonly schema: TSchema;

  public constructor() {
    const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();
    this.schema = CommandSchema.buildSchema(builder);
  }

  private static buildSchema(builder: Ro<SchemaBuilder>): TSchema {
    return builder.object(
      {
        args: builder.optional(builder.array(builder.string(), {
          description: 'Arguments passed verbatim to the executable.',
        })),
        command: builder.string({
          description: 'Allowlisted executable name, without a path or shell syntax.',
          minLength: ONE,
        }),
        cwd: builder.optional(builder.string({
          description: 'Working directory inside the project. Default: project root.',
          minLength: ONE,
        })),
        envVars: CommandSchema.envVarsField(builder),
        stdin: builder.optional(builder.string({
          description: 'Text for stdin when the tool is not used in a pipe.',
        })),
        timeoutMs: CommandSchema.timeoutField(builder),
      },
      { additionalProperties: false },
    );
  }

  private static envVarsField(builder: Ro<SchemaBuilder>): TSchema {
    return builder.optional(builder.record(ENV_KEY_PATTERN, builder.unknown(), {
      description: 'Object mapping environment variable names to string values. Shallow per-call '
        + 'overlay on the plugin `commandEnvVars` and `commandEnvFiles` values: '
        + 'same name overrides, unspecified values remain. Same rules as the '
        + 'plugin option; `PATH` and `TMPDIR` are refused.',
    }));
  }

  private static timeoutField(builder: Ro<SchemaBuilder>): TSchema {
    return builder.optional(builder.integer({
      description: 'Timeout in milliseconds. Default: 120000.',
      maximum: MAX_TIMEOUT_MS,
      minimum: MIN_TIMEOUT_MS,
    }));
  }
}
