import type { Ro } from '@/core/readonly/ro.js';
import type { TSchema } from '@sinclair/typebox';

/**
 * Validates raw host input against a TypeBox schema.
 */
export interface SchemaParser {
  readonly parse: <T>(
    schema: Ro<TSchema & { readonly parsedType?: T }>,
    raw: unknown,
    label: string,
  ) => T;
}
