/*
 * SPDX-License-Identifier: EPL-2.0
 * license-wizard managed-header v1 EPL-2.0 short 73897e75828f
 */

import { Value } from "@sinclair/typebox/value";
import type { TSchema } from "@sinclair/typebox";
import { FsError } from "./errors.js";

/**
 * Validates input against a TypeBox schema.
 * @primary
 *
 * @param {TSchema} schema
 * @param {unknown} input
 * @param {string} [label]
 * @returns {T}
 */
export function parseSchema<T>(schema: TSchema, input: unknown, label: string = "input"): T {
  if (!Value.Check(schema, input)) {
    const first: { path: string; message: string; } = Value.Errors(schema, input).First() as { path: string; message: string };
    throw new FsError(`Invalid ${label}: ${first.path}: ${first.message}`, "invalid");
  }
  return input as T;
}
