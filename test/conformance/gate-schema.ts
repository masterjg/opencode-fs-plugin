import type { ConformanceCase } from './types.js';
import type { DeepReadonly } from '../../src/core/readonly.js';
import { NO_VALUE } from '../../src/core/absent.js';

/** The JSON-schema slice the gate interprets. */
export interface JsonSchema {
  readonly additionalProperties?: boolean;
  readonly anyOf?: readonly JsonSchema[];
  readonly const?: unknown;
  readonly description?: string;
  readonly enum?: readonly unknown[];
  readonly items?: JsonSchema;
  readonly limits?: Readonly<{
    maximum?: number;
    minimum?: number;
    minItems?: number;
    minLength?: number;
  }>;
  readonly properties?: Readonly<Record<string, JsonSchema>>;
  readonly required?: readonly string[];
  readonly type?: string;
}

/** One registered tool's schema. */
export type RegisteredTool = Readonly<{ input: JsonSchema; name: string }>;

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

const withField = function withField(
  cases: readonly DeepReadonly<ConformanceCase>[],
  field: string,
): readonly DeepReadonly<ConformanceCase>[] {
  return cases.filter((item): boolean => hasField(item, field));
};

/** Collects field values from every case that sets the field. */
export const values = function values(cases: readonly DeepReadonly<ConformanceCase>[], field: string): unknown[] {
  return withField(cases, field).map((item): unknown => item.input[field]);
};

/**
 * Reports whether any invalid-input case matches a field predicate.
 *
 * @param cases - Conformance cases.
 * @param field - Input field.
 * @param predicate - Value predicate.
 * @returns True when a matching invalid-input case exists.
 */
export const invalid = function invalid(
  cases: readonly DeepReadonly<ConformanceCase>[],
  field: string,
  predicate: (value: unknown) => boolean,
): boolean {
  return withField(cases, field).some(
    (item): boolean => predicate(item.input[field]) && item.expect?.code === 'invalid',
  );
};

/**
 * Checks whether an array value contains an empty string entry.
 *
 * @param value - Candidate array value.
 * @returns True when the array includes an empty entry.
 */
export const isEmptyEntry = (value: unknown): boolean => Array.isArray(value) && value.includes('');

/**
 * Collects literal values accepted by a schema field.
 *
 * @param schema - Field schema.
 * @returns Accepted literals.
 */
const literals = (schema: JsonSchema): unknown[] => {
  if (schema.enum !== NO_VALUE) {
    return [...schema.enum];
  }
  return (schema.anyOf ?? []).flatMap((part: JsonSchema): unknown[] => {
    if (part.const === NO_VALUE) {
      return [];
    }
    return [part.const];
  });
};

/**
 * Reports every schema literal missing from observed field values.
 *
 * @param seen - Observed field values.
 * @param schema - Field schema.
 * @param audit - Audit collector.
 * @param field - Input field.
 */
export const literalsFor = (seen: readonly unknown[], schema: JsonSchema, audit: Audit, field: string): void => {
  for (const literal of literals(schema)) {
    if (!seen.includes(literal)) {
      audit.report(`${audit.tool.name}.${field}: no ${JSON.stringify(literal)} case`);
    }
  }
};
