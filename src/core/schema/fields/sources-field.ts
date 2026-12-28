import { OptionalNonemptyPathsField } from './optional-nonempty-paths-field.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TypeBoxSchemaBuilder } from '../type-box-schema-builder.js';

/** Optional copy source list field. */
export class SourcesField extends OptionalNonemptyPathsField {
  public constructor(builder: Ro<TypeBoxSchemaBuilder>) {
    super(builder);
  }
}
