import { CatalogSchema } from '@/tools/shared/schema/catalog-schema.js';
import spec from './mountpoint-schema.json' with { type: 'json' };
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema metadata and field definition for the `mountpoint` tool. */
export class MountpointSchema extends CatalogSchema {
  public constructor() {
    super(spec, new TypeBoxSchemaBuilder());
  }
}
