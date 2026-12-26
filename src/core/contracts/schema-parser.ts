import type { Ro } from '../support/readonly/ro.js';
import type { TSchema } from '@sinclair/typebox';

/** Validates raw host input against a TypeBox schema. */
export interface SchemaParser {
  parse<T>(schema: Ro<TSchema>, raw: unknown, label: string): T;
}
