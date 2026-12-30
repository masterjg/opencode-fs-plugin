import type { TSchema } from '@sinclair/typebox';
import { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

/**
 * Shared strict object schema used by schema parser tests.
 */
export const schema: TSchema = new TypeBoxSchemaBuilder().object({
  name: new TypeBoxSchemaBuilder().string(),
}, { additionalProperties: false });
