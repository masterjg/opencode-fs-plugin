import { CatalogSchema } from '@/tools/shared/schema/catalog-schema.js';
import spec from './tail-schema.json' with { type: 'json' };
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema metadata and field definition for the `tail` tool. */
export class TailSchema extends CatalogSchema {
  public constructor() {
    super(spec, new TypeBoxSchemaBuilder());
  }
}
