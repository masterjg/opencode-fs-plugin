import { CatalogSchema } from '@/tools/shared/schema/catalog-schema.js';
import spec from './ln-schema.json' with { type: 'json' };
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema metadata and field definition for the `ln` tool. */
export class LnSchema extends CatalogSchema {
  public constructor() {
    super(spec, new TypeBoxSchemaBuilder());
  }
}
