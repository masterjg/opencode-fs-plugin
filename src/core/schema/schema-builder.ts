import type {
  SchemaOptions,
  TArray,
  TBoolean,
  TInteger,
  TLiteral,
  TLiteralValue,
  TObject,
  TOptionalWithFlag,
  TRecord,
  TSchema,
  TString,
  TUnknown,
  Union as TypeBoxUnion,
} from '@sinclair/typebox';

/** Builds TypeBox schema nodes through one injectable service. */
export interface SchemaBuilder {
  readonly array: <Node extends TSchema>(items: Node, options?: Readonly<SchemaOptions>) => TArray<Node>;
  readonly boolean: (options?: Readonly<SchemaOptions>) => TBoolean;
  readonly integer: (options?: Readonly<SchemaOptions>) => TInteger;
  readonly literal: <const Value extends TLiteralValue>(
    value: Value,
    options?: Readonly<SchemaOptions>,
  ) => TLiteral<Value>;
  readonly object: <const Properties extends Record<string, TSchema>>(
    properties: Properties,
    options?: Readonly<SchemaOptions>,
  ) => TObject<Properties>;
  readonly optional: <Node extends TSchema>(node: Node) => TOptionalWithFlag<Node, true>;
  readonly record: <Value extends TSchema>(
    pattern: string,
    value: Value,
    options?: Readonly<SchemaOptions>,
  ) => TRecord<TString, Value>;
  readonly string: (options?: Readonly<SchemaOptions>) => TString;
  readonly union: <const Branches extends TSchema[]>(
    branches: readonly [...Branches],
    options?: Readonly<SchemaOptions>,
  ) => TypeBoxUnion<Branches>;
  readonly unknown: (options?: Readonly<SchemaOptions>) => TUnknown;
}
