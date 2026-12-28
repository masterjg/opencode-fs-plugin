import { CatalogSchema } from '@/tools/shared/schema/catalog-schema.js';
import spec from './rev-schema.json' with { type: 'json' };
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema metadata and field definition for the `rev` tool. */
export class RevSchema extends CatalogSchema {
  public constructor() {
    super(spec, new TypeBoxSchemaBuilder());
  }
}
