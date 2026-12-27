import { OptionalFlagField } from '@/core/schema/fields/optional-flag-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

const builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();

/** Schema definition for the `uname` tool. */
export class UnameSchema implements SchemaProvider {
  public readonly schema: TSchema = builder.object(
    {
      kernel: new OptionalFlagField(builder, 'Print the kernel name (`-s`).').build(),
      machine: new OptionalFlagField(builder, 'Print the machine hardware name (`-m`).').build(),
      nodename: new OptionalFlagField(builder, 'Print the hostname (`-n`).').build(),
      release: new OptionalFlagField(builder, 'Print the kernel release (`-r`).').build(),
      version: new OptionalFlagField(builder, 'Print the kernel version (`-v`).').build(),
    },
    { additionalProperties: false },
  );
}
