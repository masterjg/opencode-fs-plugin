import { Schema as CatalogSchema } from '@/core/schema/catalog/schema.js';
import spec from '@/tools/system/command/surface/schema.json' with { type: 'json' };
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/**
 * Schema metadata and field definition for the `command` tool.
 */
export class Schema extends CatalogSchema {
  public constructor() {
    super(spec, new TypeBoxSchemaBuilder());
  }
}
