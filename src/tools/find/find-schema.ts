import { CatalogSchema } from '@/core/schema/catalog-schema.js';
import spec from './find-schema.json' with { type: 'json' };
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema metadata and field definition for the `find` tool. */
export class FindSchema extends CatalogSchema {
  /** Builds the find schema from its catalog document. */
  public constructor() {
    super(spec, new TypeBoxSchemaBuilder());
  }
}
