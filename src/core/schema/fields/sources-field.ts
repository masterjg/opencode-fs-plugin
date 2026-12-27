import { OptionalNonemptyPathsField } from './optional-nonempty-paths-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';

/** Optional copy source list field. */
export class SourcesField extends OptionalNonemptyPathsField {
  public constructor(builder: Ro<SchemaBuilder>) {
    super(builder);
  }
}
