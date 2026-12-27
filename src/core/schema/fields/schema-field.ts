import type { TSchema } from '@sinclair/typebox';

/** Builds one reusable tool schema field. */
export interface SchemaField {
  readonly build: () => TSchema;
}
