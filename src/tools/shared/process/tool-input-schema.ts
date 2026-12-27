import type { Ro } from '@/core/support/readonly/ro.js';
import type { SchemaBuilder } from '@/core/schema/schema-builder.js';
import type { SchemaProvider } from '@/core/contracts/schema-provider.js';
import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Base class for tool input schemas shared by process tools. */
export abstract class ToolInputSchema implements SchemaProvider {
  public readonly schema: TSchema;

  private readonly builder: Ro<SchemaBuilder> = new TypeBoxSchemaBuilder();

  public constructor() {
    this.schema = this.builder.object(
      this.fields(),
      { additionalProperties: false },
    );
  }

  protected get schemaBuilder(): Ro<SchemaBuilder> {
    return this.builder;
  }

  protected abstract fields(): Record<string, TSchema>;
}
