import { type Audit, hasField, invalid, isEmptyEntry, type JsonSchema, literalsFor, values } from "./gate-schema.js";
import { magic0, magic1, magic2 } from "../magic-numbers.js";
import { NO_VALUE } from "../../src/core/absent.js";

/**
 * Reports a missing empty-array rejection.
 *
 * @param schema - Field schema.
 * @param audit - Audit collector.
 * @param field - Input field.
 */
const arrayEmpty = function arrayEmpty(schema: JsonSchema, audit: Audit, field: string): void {
  const {limits} = schema;
  if (limits?.minItems === NO_VALUE || limits.minItems < magic1) {return;}
  const rejected: boolean = invalid(audit.cases, field, (value: unknown) : boolean => Array.isArray(value) && value.length === magic0);
  if (!rejected) {audit.report(`${audit.tool.name}.${field}: no empty-array rejection`);}
};

/**
 * Reports a missing empty-entry rejection.
 *
 * @param audit - Audit collector.
 * @param schema - Field schema.
 * @param field - Input field.
 */
const arrayItems = function arrayItems(audit: Audit, schema: JsonSchema, field: string): void {
  if ((schema.items?.limits?.minLength ?? magic0) < magic1) {return;}
  const covered: boolean = invalid(audit.cases, field, isEmptyEntry);
  if (!covered) {audit.report(`${audit.tool.name}.${field}: no empty-entry rejection`);}
};

/**
 * Reports a missing multi-entry array case.
 *
 * @param seen - Observed field values.
 * @param field - Input field.
 * @param audit - Audit collector.
 */
const arrayMulti = function arrayMulti(seen: readonly unknown[], field: string, audit: Audit): void {
  const arrays: readonly unknown[][] = seen.filter((value: unknown) : value is unknown[] => Array.isArray(value));
  if (!arrays.some((value: readonly unknown[]) : boolean => value.length >= magic2)) {audit.report(`${audit.tool.name}.${field}: no multi-entry case`);}
};

/**
 * Audits array schema constraints against the cases.
 *
 * @param field - Input field.
 * @param schema - Field schema.
 * @param audit - Audit collector.
 */
export const arrayField = function arrayField(field: string, schema: JsonSchema, audit: Audit): void {
  if (schema.type !== "array") {return;}
  arrayEmpty(schema, audit, field);
  arrayMulti(values(audit.cases, field), field, audit);
  arrayItems(audit, schema, field);
};

/**
 * Reports missing true and false cases for a boolean field.
 *
 * @param audit - Audit collector.
 * @param field - Input field.
 * @param seen - Observed field values.
 */
const booleanField = function booleanField(audit: Audit, field: string, seen: readonly unknown[]): void {
  if (!seen.includes(true)) {audit.report(`${audit.tool.name}.${field}: no true case`);}
  if (!seen.includes(false)) {audit.report(`${audit.tool.name}.${field}: no false case`);}
};

/**
 * Reports a missing above-maximum rejection or maximum value.
 *
 * @param maximumValue - Maximum value.
 * @param seen - Observed field values.
 * @param field - Input field.
 * @param audit - Audit collector.
 */
const maximum = function maximum(maximumValue: number, seen: readonly unknown[], field: string, audit: Audit): void {
  if (!invalid(audit.cases, field, (value: unknown) : boolean => typeof value === "number" && value > maximumValue)) {audit.report(`${audit.tool.name}.${field}: no above-maximum rejection`);}
  if (!seen.includes(maximumValue)) {audit.report(`${audit.tool.name}.${field}: no maximum value`);}
};

/**
 * Reports a missing minimum value or below-minimum rejection.
 *
 * @param minimumValue - Minimum value.
 * @param field - Input field.
 * @param audit - Audit collector.
 * @param seen - Observed field values.
 */
const minimum = function minimum(minimumValue: number, field: string, audit: Audit, seen: readonly unknown[]): void {
  const missing: boolean = !seen.includes(minimumValue);
  const unrejected: boolean = !invalid(audit.cases, field, (value: unknown) : boolean => typeof value === "number" && value < minimumValue);
  if (missing) {audit.report(`${audit.tool.name}.${field}: no minimum value`);}
  if (unrejected) {audit.report(`${audit.tool.name}.${field}: no below-minimum rejection`);}
};

/**
 * Audits numeric schema limits.
 *
 * @param field - Input field.
 * @param schema - Field schema.
 * @param audit - Audit collector.
 */
const numericField = function numericField(field: string, schema: JsonSchema, audit: Audit): void {
  const seen: unknown[] = values(audit.cases, field);
  const minimumValue: number | undefined = schema.limits?.minimum;
  const maximumValue: number | undefined = schema.limits?.maximum;
  if (minimumValue !== NO_VALUE) {minimum(minimumValue, field, audit, seen);}
  if (maximumValue !== NO_VALUE) {maximum(maximumValue, seen, field, audit);}
};

/**
 * Reports a missing empty-string rejection.
 *
 * @param audit - Audit collector.
 * @param schema - Field schema.
 * @param field - Input field.
 */
const stringField = function stringField(audit: Audit, schema: JsonSchema, field: string): void {
  if ((schema.limits?.minLength ?? magic0) < magic1) {return;}
  if (!invalid(audit.cases, field, (value: unknown) : boolean => value === "")) {audit.report(`${audit.tool.name}.${field}: no empty-string rejection`);}
};

/**
 * Audits every declared schema property.
 *
 * @param audit - Audit collector.
 * @param properties - Declared properties.
 */
export const fields = function fields(audit: Audit, properties: Readonly<Record<string, JsonSchema>>): void {
  for (const [field, schema] of Object.entries(properties)) {
    if (!audit.cases.some((item): boolean => hasField(item, field))) {audit.report(`${audit.tool.name}.${field}: no case exercises the field`);}
    const seen: unknown[] = values(audit.cases, field);
    if (schema.type === "boolean") {booleanField(audit, field, seen);}
    if (schema.type === "string") {stringField(audit, schema, field);}
    if (schema.type === "integer") {numericField(field, schema, audit);}
    literalsFor(seen, schema, audit, field);
    arrayField(field, schema, audit);
  }
};

/**
 * Reports missing rejections for required fields.
 *
 * @param audit - Audit collector.
 * @param requiredFields - Required field names.
 */
export const required = function required(audit: Audit, requiredFields: readonly string[]): void {
  for (const field of requiredFields) {
    if (!audit.cases.some((item): boolean => !hasField(item, field) && item.expect?.code === "invalid")) {audit.report(`${audit.tool.name}.${field}: no missing-field rejection`);}
  }
};

/**
 * Reports a missing unknown-property rejection for a closed schema.
 *
 * @param audit - Audit collector.
 * @param closed - Whether the schema is closed.
 */
export const unknown = function unknown(audit: Audit, closed: boolean): void {
  if (!closed) {return;}
  const rejected: boolean = audit.cases.some((item): boolean => Object.keys(item.input).some((key: string): boolean => audit.tool.input.properties?.[key] === NO_VALUE) && item.expect?.code === "invalid");
  if (!rejected) {audit.report(`${audit.tool.name}: no unknown-property rejection`);}
};
