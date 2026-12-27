import { OptionalFlagField } from './optional-flag-field.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../schema-builder.js';
import type { SchemaField } from './schema-field.js';
import type { TSchema } from '@sinclair/typebox';

/** Optional verbose-headers flag field. */
export class VerboseHeadersField implements SchemaField {
  private readonly delegate: OptionalFlagField;

  public constructor(builder: Ro<SchemaBuilder>) {
    this.delegate = new OptionalFlagField(builder, 'Always print file headers (`-v`).');
  }

  public build(): TSchema {
    return this.delegate.build();
  }
}
