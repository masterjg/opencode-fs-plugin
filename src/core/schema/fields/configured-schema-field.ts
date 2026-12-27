import { MutableSchemaParameterCopier } from '../mutable-schema-parameter-copier.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaField } from './schema-field.js';
import type { SchemaParameterCopier } from '../schema-parameter-copier.js';
import type { TSchema } from '@sinclair/typebox';

/** Base schema field storing one prebuilt TypeBox schema node. */
export abstract class ConfiguredSchemaField implements SchemaField {
  private readonly copier: Ro<SchemaParameterCopier> = new MutableSchemaParameterCopier();

  private readonly stored: Ro<TSchema>;

  protected constructor(schema: Ro<TSchema>) {
    this.stored = schema;
  }

  public build(): TSchema {
    return this.copier.copy(this.stored);
  }
}
