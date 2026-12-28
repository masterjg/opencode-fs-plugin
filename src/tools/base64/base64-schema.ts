import { CatalogSchema } from '@/tools/shared/schema/catalog-schema.js';
import spec from './base64-schema.json' with { type: 'json' };
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/** Schema metadata and field definition for the `base64` tool. */
export class Base64Schema extends CatalogSchema {
  public constructor() {
    super(spec, new TypeBoxSchemaBuilder());
  }
}
