import {
  Array as arraySchema,
  Boolean as booleanSchema,
  Integer as integerSchema,
  Literal as literalSchema,
  Object as objectSchema,
  Optional as optionalSchema,
  Record as recordSchema,
  type SchemaOptions,
  String as stringSchema,
  type TArray,
  type TBoolean,
  type TInteger,
  type TLiteral,
  type TLiteralValue,
  type TObject,
  type TOptionalWithFlag,
  type TRecord,
  type TSchema,
  type TString,
  type TUnknown,
  type Union as TypeBoxUnion,
  Union as unionSchema,
  Unknown as unknownSchema,
} from '@sinclair/typebox';
import type { SchemaBuilder } from './schema-builder.js';

const typeBoxBuilders = {
  array: arraySchema,
  boolean: booleanSchema,
  integer: integerSchema,
  literal: literalSchema,
  object: objectSchema,
  optional: optionalSchema,
  record: recordSchema,
  string: stringSchema,
  union: unionSchema,
  unknown: unknownSchema,
};

/** TypeBox-backed schema builder for tool input contracts. */
export class TypeBoxSchemaBuilder implements SchemaBuilder {
  private readonly builders = typeBoxBuilders;

  public array<Node extends TSchema>(
    items: Node,
    options?: Readonly<SchemaOptions>,
  ): TArray<Node> {
    return this.builders.array(items, options);
  }

  public boolean(options?: Readonly<SchemaOptions>): TBoolean {
    return this.builders.boolean(options);
  }

  public integer(options?: Readonly<SchemaOptions>): TInteger {
    return this.builders.integer(options);
  }

  public literal<const Value extends TLiteralValue>(
    value: Value,
    options?: Readonly<SchemaOptions>,
  ): TLiteral<Value> {
    return this.builders.literal(value, options);
  }

  public object<const Properties extends Record<string, TSchema>>(
    properties: Properties,
    options?: Readonly<SchemaOptions>,
  ): TObject<Properties> {
    return this.builders.object(properties, options);
  }

  public optional<Node extends TSchema>(node: Node): TOptionalWithFlag<Node, true> {
    return this.builders.optional(node);
  }

  public record<Value extends TSchema>(
    pattern: string,
    value: Value,
    options?: Readonly<SchemaOptions>,
  ): TRecord<TString, Value> {
    return this.builders.record(
      this.builders.string({ pattern }),
      value,
      options,
    );
  }

  public string(options?: Readonly<SchemaOptions>): TString {
    return this.builders.string(options);
  }

  public union<const Branches extends TSchema[]>(
    branches: readonly [...Branches],
    options?: Readonly<SchemaOptions>,
  ): TypeBoxUnion<Branches> {
    const mutableBranches: [...Branches] = [...branches];
    return this.builders.union(mutableBranches, options);
  }

  public unknown(options?: Readonly<SchemaOptions>): TUnknown {
    return this.builders.unknown(options);
  }
}
