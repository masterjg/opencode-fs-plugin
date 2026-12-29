import type { Ro } from '../../support/readonly/ro.js';
import type { TSchema } from '@sinclair/typebox';

/** Adds optional background-job controls to a tool input schema. */
export interface SchemaDecorator {
  readonly decorate: (schema: Ro<TSchema>) => TSchema;
}
