import { ONE, ZERO } from "./numbers.js";
import type { DeepReadonly } from "./readonly.js";
import { FsError } from "./errors.js";
import type { TSchema } from "@sinclair/typebox";
import { value } from "./typebox.js";
import type { ValueError } from "@sinclair/typebox/errors";
/**
 * A schema that records the caller-chosen parsed type. The link is type-only;
 * validation still runs against the plain TypeBox schema at runtime.
 */
type ValidatedSchema<T> = TSchema & { readonly parsedType?: T };
const DEFAULT_LABEL: string = "input";
/**
 * Converts a deeply readonly schema to TypeBox's mutable schema shape.
 *
 * @param schema - Read-only schema.
 * @returns Mutable schema with a copied parameter list.
 */
const isUnknownArray = function isUnknownArray(input: unknown): input is unknown[] {
  return Array.isArray(input);
};

const copyParams = function copyParams(input: unknown): unknown[] {
  return isUnknownArray(input) ? input.map((item: unknown): unknown => item) : [];
};

export const mutableSchema = function mutableSchema(schema: DeepReadonly<TSchema>): TSchema {
  return { ...schema, params: copyParams(schema.params) };
};
/**
 * Validates input against a TypeBox schema.
 *
 * @param schema -
 * @param input -
 * @param label -
 * @returns
 */
/**
 * @param input -
 * @param schema -
 * @returns
 */
const matchesSchema = function matchesSchema<T>(input: unknown, schema: DeepReadonly<ValidatedSchema<T>>): input is T {
  return value.check(mutableSchema(schema), input);
};
/**
 * Validates input against a TypeBox schema.
 *
 * @param schema -
 * @param input -
 * @param label -
 * @returns
 */
export const parseSchema = function parseSchema<T>(schema: DeepReadonly<ValidatedSchema<T>>, input: unknown, label: string = DEFAULT_LABEL): T {
  if (!matchesSchema<T>(input, schema)) {
    const checkedSchema: TSchema = mutableSchema(schema);
    const details: string = Array.from(value.errors(checkedSchema, input))
      .slice(ZERO, ONE)
      .map((first: DeepReadonly<ValueError>): string => `: ${first.path}: ${first.message}`)
      .join("");
    throw new FsError(`Invalid ${label}${details}`, "invalid");
  }
  return input;
};