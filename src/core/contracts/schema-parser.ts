import type { Ro } from '../support/readonly/ro.js';
import type { TSchema } from '@sinclair/typebox';

/** Validates raw host input against a TypeBox schema. */
export interface SchemaParser {
  readonly parse: (
    schema: Ro<TSchema>,
    raw: unknown,
    label: string,
  ) => unknown;
}
