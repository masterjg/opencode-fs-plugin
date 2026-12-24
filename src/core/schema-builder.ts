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
import { typebox } from './typebox.js';

/** Builds a string schema node with the given options. */
export const schemaString = function schemaString(options?: Readonly<SchemaOptions>): TString {
  return typebox.string(options);
};

/** Builds a boolean schema node with the given options. */
export const schemaBoolean = function schemaBoolean(options?: Readonly<SchemaOptions>): TBoolean {
  return typebox.boolean(options);
};

/** Builds an integer schema node with the given options. */
export const schemaInteger = function schemaInteger(options?: Readonly<SchemaOptions>): TInteger {
  return typebox.integer(options);
};

/** Builds an unknown schema node with the given options. */
export const schemaUnknown = function schemaUnknown(options?: Readonly<SchemaOptions>): TUnknown {
  return typebox.unknown(options);
};

/** Builds a literal schema node for one constant value. */
export const schemaLiteral = function schemaLiteral<const Value extends TLiteralValue>(
  value: Value,
  options?: Readonly<SchemaOptions>,
): TLiteral<Value> {
  return typebox.literal(value, options);
};

/** Builds an optional wrapper around one schema node. */
export const schemaOptional = function schemaOptional<Node extends TSchema>(
  node: Node,
): TOptionalWithFlag<Node, true> {
  return typebox.optional(node);
};

/** Builds an array schema node for the given item schema. */
export const schemaArray = function schemaArray<Node extends TSchema>(
  items: Node,
  options?: Readonly<SchemaOptions>,
): TArray<Node> {
  return typebox.array(items, options);
};

/** Builds a union schema node from the given branches. */
export const schemaUnion = function schemaUnion<const Branches extends TSchema[]>(
  branches: readonly [...Branches],
  options?: Readonly<SchemaOptions>,
): TypeBoxUnion<Branches> {
  const mutableBranches: [...Branches] = [...branches];
  return typebox.union(mutableBranches, options);
};

/** Builds a record schema node with a string-pattern key schema. */
export const schemaRecord = function schemaRecord<Value extends TSchema>(
  pattern: string,
  value: Value,
  options?: Readonly<SchemaOptions>,
): TRecord<TString, Value> {
  return typebox.record(
    typebox.string({ pattern }),
    value,
    options,
  );
};

/** Builds an object schema node from typed property schemas. */
export const schemaObject = function schemaObject<const Properties extends Record<string, TSchema>>(
  properties: Properties,
  options?: Readonly<SchemaOptions>,
): TObject<Properties> {
  return typebox.object(properties, options);
};
