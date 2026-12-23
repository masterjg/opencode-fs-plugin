import {
  Array as array,
  Boolean as boolean,
  Composite as composite,
  Integer as integer,
  Literal as literal,
  Object as object,
  Optional as optional,
  Record as record,
  String as stringType,
  Union as union,
  Unknown as unknown,
} from '@sinclair/typebox';
import { Value } from '@sinclair/typebox/value';

/**
 * Lower-camel aliases for TypeBox schema builders.
 *
 * @public
 */
export const typebox = {
  array,
  boolean,
  composite,
  integer,
  literal,
  object,
  optional,
  record,
  string: stringType,
  union,
  unknown,
};

/**
 * Lower-camel aliases for TypeBox value helpers.
 *
 * @public
 */
export const value = {
  check: Value.Check,
  errors: Value.Errors,
};
