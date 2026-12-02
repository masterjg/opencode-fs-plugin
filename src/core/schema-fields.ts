import { Type } from "@sinclair/typebox";
import type { TInteger, TLiteral, TOptional, TUnion } from "@sinclair/typebox";

/**
 * Builds the standard millisecond timeout field.
 *
 * @param description - Field description.
 * @param minimum - Minimum accepted value.
 * @returns The optional integer schema.
 */
export function timeoutMsField(description: string, minimum: number = 100): TOptional<TInteger> {
  return Type.Optional(
    Type.Integer({
      minimum,
      maximum: 600_000,
      description,
    }),
  );
}

/**
 * Builds the shared archive operation field.
 *
 * @param description - Field description.
 * @returns The operation union.
 */
export function archiveModeField(description: string): TUnion<[TLiteral<"create">, TLiteral<"list">, TLiteral<"extract">]> {
  return Type.Union([
    Type.Literal("create"),
    Type.Literal("list"),
    Type.Literal("extract"),
  ], { description });
}
