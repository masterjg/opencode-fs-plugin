import type { Ro } from '../support/readonly/ro.js';
import type { TSchema } from '@sinclair/typebox';

/** Produces a mutable schema copy with a copied parameter list. */
export interface SchemaParameterCopier {
  readonly copy: (schema: Ro<TSchema>) => TSchema;
}
