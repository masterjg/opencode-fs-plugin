import {
  Composite as composite,
  type SchemaOptions,
  type TSchema,
} from '@sinclair/typebox';
import type { BackgroundSchemaDecorator } from './background-schema-decorator.js';
import { MutableSchemaParameterCopier } from '../../schema/mutable-schema-parameter-copier.js';
import type { Ro } from '../../support/readonly/ro.js';
import type { SchemaBuilder } from '../../schema/schema-builder.js';
import type { SchemaParameterCopier } from '../../schema/schema-parameter-copier.js';

const BACKGROUND_DESCRIPTION: string = [
  'Run this operation as a background job and return a job id immediately.',
  'Use fs.job to wait, inspect, cancel, or list jobs.',
].join(' ');

/** Decorates tool schemas with the optional background job flag. */
export class BackgroundFlagSchemaDecorator implements BackgroundSchemaDecorator {
  private readonly builder: Ro<SchemaBuilder>;

  private readonly composite: typeof composite = composite;

  private readonly copier: Ro<SchemaParameterCopier> = new MutableSchemaParameterCopier();

  public constructor(builder: Ro<SchemaBuilder>) {
    this.builder = builder;
  }

  public decorate(schema: Ro<TSchema>): TSchema {
    const background: TSchema = this.builder.optional(
      this.builder.boolean({ description: BACKGROUND_DESCRIPTION }),
    );
    const control: TSchema = this.builder.object(
      { background },
      { additionalProperties: false },
    );
    const options: SchemaOptions = { additionalProperties: false };
    return this.composite(
      [this.copier.copy(schema), control],
      options,
    );
  }
}
