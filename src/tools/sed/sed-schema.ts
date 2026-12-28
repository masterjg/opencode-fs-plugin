import { CatalogSchema } from '@/tools/shared/schema/catalog-schema.js';
import spec from './sed-schema.json' with { type: 'json' };
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema metadata and field definition for the `sed` tool. */
export class SedSchema extends CatalogSchema {
  public constructor() {
    super(spec, new TypeBoxSchemaBuilder());
  }
}
