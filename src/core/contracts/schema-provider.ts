import type { TSchema } from '@sinclair/typebox';

/**
 * Contract for a class exposing its TypeBox input schema.
 */
export interface SchemaProvider {
  readonly schema: TSchema;
}
