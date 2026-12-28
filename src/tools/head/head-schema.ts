import { CatalogSchema } from '@/tools/shared/schema/catalog-schema.js';
import spec from './head-schema.json' with { type: 'json' };
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema metadata and field definition for the `head` tool. */
export class HeadSchema extends CatalogSchema {
  public constructor() {
    super(spec, new TypeBoxSchemaBuilder());
  }
}
