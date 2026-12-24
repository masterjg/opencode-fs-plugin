import { ONE, ZERO } from './numbers.js';
import { FsError } from './errors.js';
import type { Ro } from './readonly.js';
import type { TSchema } from '@sinclair/typebox';
import { value } from './typebox.js';
import type { ValueError } from '@sinclair/typebox/errors';

type ValidatedSchema<T> = TSchema & { readonly parsedType?: T };
const DEFAULT_LABEL: string = 'input';
const isUnknownArray = (input: unknown): input is unknown[] => Array.isArray(input);
const copyParams = (input: unknown): unknown[] => {
  if (isUnknownArray(input)) {
    return input.map((item: unknown): unknown => item);
  }
  return [];
};
export const mutableSchema = (schema: Ro<TSchema>): TSchema => ({ ...schema, params: copyParams(schema.params) });
const matchesSchema = function matchesSchema<T>(input: unknown, schema: Ro<ValidatedSchema<T>>): input is T {
  return value.check(mutableSchema(schema), input);
};
export const parseSchema = function parseSchema<T>(
  schema: Ro<ValidatedSchema<T>>,
  input: unknown,
  label: string = DEFAULT_LABEL,
): T {
  if (!matchesSchema<T>(input, schema)) {
    const checkedSchema: TSchema = mutableSchema(schema);
    const details: string = Array.from(value.errors(checkedSchema, input))
      .slice(ZERO, ONE)
      .map((first: Ro<ValueError>): string => `: ${first.path}: ${first.message}`)
      .join('');
    throw new FsError(`Invalid ${label}${details}`, 'invalid');
  }
  return input;
};
