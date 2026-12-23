import { HUNDRED, NUMBER_600000 } from './numbers.js';
import type {
  TInteger,
  TLiteral,
  TOptional,
  TUnion,
} from '@sinclair/typebox';
import { typebox } from './typebox.js';

/**
 * Builds the standard millisecond timeout field.
 *
 * @param description - Field description.
 * @param minimum - Minimum accepted value.
 * @returns The optional integer schema.
 */
export const timeoutMsField = function timeoutMsField(
  description: string,
  minimum: number = HUNDRED,
): TOptional<TInteger> {
  return typebox.optional(
    typebox.integer({
      description,
      maximum: NUMBER_600000,
      minimum,
    }),
  );
};

/**
 * Builds the shared archive operation field.
 *
 * @param description - Field description.
 * @returns The operation union.
 */
export const archiveModeField = function archiveModeField(
  description: string,
): TUnion<[
  TLiteral<'create'>,
  TLiteral<'list'>,
  TLiteral<'extract'>,
]> {
  return typebox.union([
    typebox.literal('create'),
    typebox.literal('list'),
    typebox.literal('extract'),
  ], {
    description,
  });
};
