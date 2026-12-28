import { CatalogSchema } from '@/tools/shared/schema/catalog-schema.js';
import spec from './tar-schema.json' with { type: 'json' };
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema metadata and field definition for the `tar` tool. */
export class TarSchema extends CatalogSchema {
  public constructor() {
    super(spec, new TypeBoxSchemaBuilder());
  }
}
