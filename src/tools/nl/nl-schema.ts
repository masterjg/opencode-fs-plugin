import { CatalogSchema } from '@/tools/shared/schema/catalog-schema.js';
import spec from './nl-schema.json' with { type: 'json' };
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema metadata and field definition for the `nl` tool. */
export class NlSchema extends CatalogSchema {
  public constructor() {
    super(spec, new TypeBoxSchemaBuilder());
  }
}
