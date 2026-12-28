import { CatalogSchema } from '@/tools/shared/schema/catalog-schema.js';
import spec from './ar-schema.json' with { type: 'json' };
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema metadata and field definition for the `ar` tool. */
export class ArSchema extends CatalogSchema {
  public constructor() {
    super(spec, new TypeBoxSchemaBuilder());
  }
}
