import { magic0, magic1, magic2 } from "./magic-numbers.js";
import { NO_VALUE } from "../src/core/absent.js";
import type { ToolResult } from "../src/core/types.js";

/**
 * Safe runtime conversions used by tests instead of unsafe type assertions.
 *
 * @public
 */

/**
 * Checks whether a value is a non-array object.
 *
 * @param value - Value to inspect.
 * @returns True when the value is a record.
 */
export const isRecord = function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
};

/**
 * Copies a value into a record or throws.
 *
 * @param value - Value to narrow.
 * @param label - Description used in the error message.
 * @returns A shallow copy of the record.
 */
export const recordOf = function recordOf(value: unknown, label: string = "value"): Record<string, unknown> {
  if (!isRecord(value)) {throw new TypeError(`${label} is not an object`);}
  return { ...value };
};

/**
 * Copies a value into an array or throws.
 *
 * @param value - Value to narrow.
 * @param label - Description used in the error message.
 * @returns A copy of the array.
 */
export const arrayOf = function arrayOf(value: unknown, label: string = "value"): unknown[] {
  if (!Array.isArray(value)) {throw new TypeError(`${label} is not an array`);}
  return value.map((entry: unknown) : unknown => entry);
};

/**
 * Narrows a value to a string or throws.
 *
 * @param value - Value to narrow.
 * @param label - Description used in the error message.
 * @returns The string value.
 */
export const stringOf = function stringOf(value: unknown, label: string = "value"): string {
  if (typeof value !== "string") {throw new TypeError(`${label} is not a string`);}
  return value;
};

/**
 * Narrows a value to a number or throws.
 *
 * @param value - Value to narrow.
 * @param label - Description used in the error message.
 * @returns The number value.
 */
export const numberOf = function numberOf(value: unknown, label: string = "value"): number {
  if (typeof value !== "number") {throw new TypeError(`${label} is not a number`);}
  return value;
};

/**
 * Narrows a value to a boolean or throws.
 *
 * @param value - Value to narrow.
 * @param label - Description used in the error message.
 * @returns The boolean value.
 */
export const booleanOf = function booleanOf(value: unknown, label: string = "value"): boolean {
  if (typeof value !== "boolean") {throw new TypeError(`${label} is not a boolean`);}
  return value;
};

/**
 * Narrows a value to a callable or throws.
 *
 * @param value - Value to narrow.
 * @param label - Description used in the error message.
 * @returns The callable value.
 */
export const functionOf = function functionOf(value: unknown, label: string = "value"): (...args: readonly unknown[]) => unknown {
  if (typeof value !== "function") {throw new TypeError(`${label} is not a function`);}
  return (...args: readonly unknown[]): unknown => Reflect.apply(value, NO_VALUE, [...args]);
};

/**
 * Narrows a value to an Error or throws.
 *
 * @param value - Value to narrow.
 * @param label - Description used in the error message.
 * @returns The error value.
 */
export const errorOf = function errorOf(value: unknown, label: string = "error"): Error {
  if (!(value instanceof Error)) {throw new TypeError(`${label} is not an Error`);}
  return value;
};

/**
 * Narrows a value to a string array or throws.
 *
 * @param value - Value to narrow.
 * @param label - Description used in the error message.
 * @returns The string array.
 */
export const stringArrayOf = function stringArrayOf(value: unknown, label: string = "value"): string[] {
  return arrayOf(value, label).map((entry: unknown): string => stringOf(entry, label));
};

/**
 * Parses JSON into an unknown value.
 *
 * @param text - JSON text.
 * @returns The parsed value.
 */
export const jsonOf = function jsonOf(text: string): unknown {
  const parsed: unknown = JSON.parse(text);
  return parsed;
};

/**
 * Parses JSON object text into a record.
 *
 * @param text - JSON text.
 * @param label - Description used in error messages.
 * @returns The parsed record.
 */
export const jsonRecordOf = function jsonRecordOf(text: string, label: string = "JSON"): Record<string, unknown> {
  return recordOf(jsonOf(text), label);
};

/**
 * Validates a tool exit code.
 *
 * @param value - Exit code value.
 * @param label - Description used in error messages.
 * @returns The validated exit code.
 */
const toolExitCodeOf = function toolExitCodeOf(value: unknown, label: string): NonNullable<ToolResult["exitCode"]> {
  const exitCode: number = numberOf(value, label);
  if (exitCode === magic0) {return magic0;}
  if (exitCode === magic1) {return magic1;}
  if (exitCode === magic2) {return magic2;}
  throw new RangeError(`${label} is not a tool exit code`);
};

/**
 * Copies a completed tool result into a validated result object.
 *
 * @param value - Value returned by a tool spec.
 * @param label - Description used in error messages.
 * @returns The validated tool result.
 */
export const toolResultOf = function toolResultOf(value: unknown, label: string = "result"): ToolResult {
  const record: Record<string, unknown> = recordOf(value, label);
  const metadata: Record<string, unknown> = recordOf(record.metadata, `${label}.metadata`);
  if (!Buffer.isBuffer(record.stdout)) {throw new TypeError(`${label}.stdout is not a Buffer`);}
  const result: { exitCode?: NonNullable<ToolResult["exitCode"]>; metadata: Record<string, unknown>; stderr?: string; stdout: Buffer } = { metadata, stdout: record.stdout };
  if (record.exitCode !== NO_VALUE) {result.exitCode = toolExitCodeOf(record.exitCode, `${label}.exitCode`);}
  if (record.stderr !== NO_VALUE) {result.stderr = stringOf(record.stderr, `${label}.stderr`);}
  return result;
};
