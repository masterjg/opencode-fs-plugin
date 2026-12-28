import { CatalogSchema } from '@/tools/shared/schema/catalog-schema.js';
import spec from './strings-schema.json' with { type: 'json' };
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema metadata and field definition for the `strings` tool. */
export class StringsSchema extends CatalogSchema {
  public constructor() {
    super(spec, new TypeBoxSchemaBuilder());
  }
}
