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

/** Formats primitive error values. */
const primitiveErrorText = function primitiveErrorText(error: unknown): string | undefined {
  if (typeof error === 'string') {
    return error;
  }
  if (typeof error === 'number' || typeof error === 'boolean' || typeof error === 'bigint') {
    return String(error);
  }
  return NO_VALUE;
};

/** Serializes an object error value. */
const structuredErrorText = function structuredErrorText(error: unknown): string {
  try {
    return JSON.stringify(error);
  } catch {
    return 'unserializable error';
  }
};

/** Formats an error-like value for assertion messages. */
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

/** Validates a rendered tool payload. */
export const renderedResultOf = (
  value: unknown,
  label: string = 'tool result',
): RenderedResult => {
  const record: Record<string, unknown> = recordOf(value, label);
  const content: string = stringOf(record.content, `${label}.content`);
  const metadata: Record<string, unknown> = recordOf(record.metadata, `${label}.metadata`);
  return { content, metadata };
};

/** Extracts a background job id from a rendered result. */
export const jobIdOf = function jobIdOf(content: string): string {
  const record: Record<string, unknown> = jsonRecordOf(content, 'job result');
  return stringOf(record.jobId, 'job result.jobId');
};
