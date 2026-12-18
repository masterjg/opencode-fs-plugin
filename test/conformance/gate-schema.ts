import type { ConformanceCase } from "./types.js";
import type { DeepReadonly } from "../../src/core/readonly.js";
import { NO_VALUE } from "../../src/core/absent.js";

/** The JSON-schema slice the gate interprets. */
export interface JsonSchema {
  readonly additionalProperties?: boolean;
  readonly anyOf?: readonly JsonSchema[];
  readonly const?: unknown;
  readonly description?: string;
  readonly enum?: readonly unknown[];
  readonly items?: JsonSchema;
  readonly limits?: Readonly<{ maximum?: number; minimum?: number; minItems?: number; minLength?: number; }>;
  readonly properties?: Readonly<Record<string, JsonSchema>>;
  readonly required?: readonly string[];
  readonly type?: string;
}

/** One registered tool's schema. */
export type RegisteredTool = Readonly<{ input: JsonSchema; name: string; }>;

/** One tool's audit inputs. */
export interface Audit {
  readonly cases: readonly DeepReadonly<ConformanceCase>[];
  readonly report: (problem: string) => void;
  readonly tool: RegisteredTool;
}

/**
 * Checks whether a case sets one input field.
 *
 * @param item - Conformance case.
 * @param field - Input field.
 * @returns True when the field is present.
 */
export const hasField = function hasField(item: DeepReadonly<ConformanceCase>, field: string): boolean {
  return Object.hasOwn(item.input, field);
};

/**
 * Collects one field value from every case that sets it.
 *
 * @param cases - Cases to inspect.
 * @param field - Input field.
 * @returns Collected values.
 */
export const values = function values(cases: readonly DeepReadonly<ConformanceCase>[], field: string): unknown[] {
  return cases.filter((item): boolean => hasField(item, field)).map((item): unknown => item.input[field]);
};

/**
 * Checks whether a case exercises a field and expects an invalid-input rejection.
 *
 * @param cases - Cases to inspect.
 * @param field - Input field.
 * @param predicate - Value test.
 * @returns True when such a rejection exists.
 */
export const invalid = function invalid(cases: readonly DeepReadonly<ConformanceCase>[], field: string, predicate: (value: unknown) => boolean): boolean {
  return cases.some((item): boolean => hasField(item, field) && predicate(item.input[field]) && item.expect?.code === "invalid");
};

/**
 * Checks whether an array value contains an empty string entry.
 *
 * @param value - Candidate array value.
 * @returns True when the array includes an empty entry.
 */
export const isEmptyEntry = function isEmptyEntry(value: unknown): boolean {
  return Array.isArray(value) && value.includes("");
};

/**
 * Collects literal values accepted by a schema field.
 *
 * @param schema - Field schema.
 * @returns Accepted literals.
 */
export const literals = function literals(schema: JsonSchema): unknown[] {
  if (schema.enum !== NO_VALUE) {return [...schema.enum];}
  return (schema.anyOf ?? []).flatMap((part: JsonSchema): unknown[] => part.const === NO_VALUE ? [] : [part.const]);
};

/**
 * Reports every schema literal missing from observed field values.
 *
 * @param seen - Observed field values.
 * @param schema - Field schema.
 * @param audit - Audit collector.
 * @param field - Input field.
 */
export const literalsFor = function literalsFor(seen: readonly unknown[], schema: JsonSchema, audit: Audit, field: string): void {
  for (const literal of literals(schema)) {
    if (!seen.includes(literal)) {audit.report(`${audit.tool.name}.${field}: no ${JSON.stringify(literal)} case`);}
  }
};
