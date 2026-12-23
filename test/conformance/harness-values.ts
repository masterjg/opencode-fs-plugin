import {
  jsonRecordOf,
  recordOf,
  stringOf,
} from '../values.js';
import { NO_VALUE } from '../../src/core/absent.js';

/** Rendered tool payload shape. */
export interface RenderedResult {
  readonly content: string;
  readonly metadata: Readonly<Record<string, unknown>>;
}

/**
 * Formats primitive error values.
 *
 * @param error - Suspected primitive.
 * @returns Printable text, or undefined when not a primitive.
 */
const primitiveErrorText = function primitiveErrorText(error: unknown): string | undefined {
  if (typeof error === 'string') {
    return error;
  }
  if (typeof error === 'number' || typeof error === 'boolean' || typeof error === 'bigint') {
    return String(error);
  }
  return NO_VALUE;
};

/**
 * Serializes an object error value.
 *
 * @param error - Object error value.
 * @returns JSON text or a fallback.
 */
const structuredErrorText = function structuredErrorText(error: unknown): string {
  try {
    return JSON.stringify(error);
  } catch {
    return 'unserializable error';
  }
};

/**
 * Formats an error-like value for assertion messages.
 *
 * @param error - Caught error value.
 * @returns Printable text.
 */
export const errorText = function errorText(error: unknown): string {
  if (error instanceof Error) {
    return error.message;
  }
  const primitive: string | undefined = primitiveErrorText(error);
  if (primitive !== NO_VALUE) {
    return primitive;
  }
  if (typeof error === 'symbol') {
    return error.description ?? error.toString();
  }
  if (typeof error === 'function') {
    return `[function ${error.name}]`;
  }
  if (error === NO_VALUE) {
    return 'undefined';
  }
  return structuredErrorText(error);
};

/**
 * Validates a rendered tool payload.
 *
 * @param value - Raw tool result.
 * @param label - Description used in errors.
 * @returns The validated payload.
 */
export const renderedResultOf = function renderedResultOf(
  value: unknown,
  label: string = 'tool result',
): RenderedResult {
  const record: Record<string, unknown> = recordOf(value, label);
  return {
    content: stringOf(record.content, `${label}.content`),
    metadata: recordOf(record.metadata, `${label}.metadata`),
  };
};

/**
 * Extracts a background job id from a rendered result.
 *
 * @param content - Rendered result text.
 * @returns The job id.
 */
export const jobIdOf = function jobIdOf(content: string): string {
  const record: Record<string, unknown> = jsonRecordOf(content, 'job result');
  return stringOf(record.jobId, 'job result.jobId');
};
