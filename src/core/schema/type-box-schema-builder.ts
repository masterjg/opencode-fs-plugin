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

/**
 * TypeBox-backed schema builder for tool input contracts.
 */
export class TypeBoxSchemaBuilder {
  private readonly builders = typeBoxBuilders;

  /**
   * Handles the array operation.
   *
   * @param items The items input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public array<Node extends TSchema>(
    items: Node,
    options?: Readonly<SchemaOptions>,
  ): TArray<Node> {
    return this.builders.array(items, options);
  }

  /**
   * Handles the boolean operation.
   *
   * @param options The options input.
   * @returns The resulting value.
   */
  public boolean(options?: Readonly<SchemaOptions>): TBoolean {
    return this.builders.boolean(options);
  }

  /**
   * Handles the integer operation.
   *
   * @param options The options input.
   * @returns The resulting value.
   */
  public integer(options?: Readonly<SchemaOptions>): TInteger {
    return this.builders.integer(options);
  }

  /**
   * Handles the literal operation.
   *
   * @param value The value input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public literal<const Value extends TLiteralValue>(
    value: Value,
    options?: Readonly<SchemaOptions>,
  ): TLiteral<Value> {
    return this.builders.literal(value, options);
  }

  /**
   * Handles the object operation.
   *
   * @param properties The properties input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public object<const Properties extends Record<string, TSchema>>(
    properties: Properties,
    options?: Readonly<SchemaOptions>,
  ): TObject<Properties> {
    return this.builders.object(properties, options);
  }

  /**
   * Handles the optional operation.
   *
   * @param node The node input.
   * @returns The resulting value.
   */
  public optional<Node extends TSchema>(node: Node): TOptionalWithFlag<Node, true> {
    return this.builders.optional(node);
  }

  /**
   * Handles the record operation.
   *
   * @param pattern The pattern input.
   * @param value The value input.
   * @param options The options input.
   * @returns The resulting value.
   */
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

  /**
   * Handles the string operation.
   *
   * @param options The options input.
   * @returns The resulting value.
   */
  public string(options?: Readonly<SchemaOptions>): TString {
    return this.builders.string(options);
  }

  /**
   * Handles the union operation.
   *
   * @param branches The branches input.
   * @param options The options input.
   * @returns The resulting value.
   */
  public union<const Branches extends TSchema[]>(
    branches: readonly [...Branches],
    options?: Readonly<SchemaOptions>,
  ): TypeBoxUnion<Branches> {
    const mutableBranches: [...Branches] = [...branches];
    return this.builders.union(mutableBranches, options);
  }

  /**
   * Handles the unknown operation.
   *
   * @param options The options input.
   * @returns The resulting value.
   */
  public unknown(options?: Readonly<SchemaOptions>): TUnknown {
    return this.builders.unknown(options);
  }
}
