import {
  Composite as composite,
  type SchemaOptions,
  type TSchema,
} from '@sinclair/typebox';
import type { SchemaDecorator as BackgroundSchemaDecorator } from '@/core/execution/background/schema-decorator.js';
import { MutableSchemaParameterCopier } from '@/core/schema/mutable-schema-parameter-copier.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { TypeBoxSchemaBuilder } from '@/core/schema/type-box-schema-builder.js';

const BACKGROUND_DESCRIPTION: string = [
  'Run this operation as a background job and return a job id immediately.',
  'Use fs.job to wait, inspect, cancel, or list jobs.',
].join(' ');

/** Decorates tool schemas with the optional background job flag. */
export class FlagSchemaDecorator implements BackgroundSchemaDecorator {
  private readonly builder: Ro<TypeBoxSchemaBuilder>;

  private readonly composite: typeof composite = composite;

  private readonly copier: MutableSchemaParameterCopier = new MutableSchemaParameterCopier();

  public constructor(builder: Ro<TypeBoxSchemaBuilder>) {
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
