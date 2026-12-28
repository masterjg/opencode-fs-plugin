import { CatalogSchema } from '@/core/schema/catalog-schema.js';
import spec from './od-schema.json' with { type: 'json' };
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema metadata and field definition for the `od` tool. */
export class OdSchema extends CatalogSchema {
  public constructor() {
    super(spec, new TypeBoxSchemaBuilder());
  }
}
