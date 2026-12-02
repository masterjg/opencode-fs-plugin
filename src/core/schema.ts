import { Value } from "@sinclair/typebox/value";
import type { TSchema } from "@sinclair/typebox";
import { FsError } from "./errors.js";

/**
 * A schema that records the caller-chosen parsed type. The link is type-only;
 * validation still runs against the plain TypeBox schema at runtime.
 */
type ValidatedSchema<T> = TSchema & { readonly parsedType?: T };

const DEFAULT_LABEL: string = "input";

/**
 * Validates input against a TypeBox schema.
 * @primary
 *
 * @param {ValidatedSchema<T>} schema
 * @param {unknown} input
 * @param {string} [label]
 * @returns {T}
 */
export function parseSchema<T>(schema: ValidatedSchema<T>, input: unknown, label: string = DEFAULT_LABEL): T {
  if (!Value.Check(schema, input)) {
    const first: { path: string; message: string; } = Value.Errors(schema, input).First() as { path: string; message: string };
    throw new FsError(`Invalid ${label}: ${first.path}: ${first.message}`, "invalid");
  }
  return input as T;
}
