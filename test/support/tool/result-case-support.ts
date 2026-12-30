import { expect } from 'vitest';
import type { Ro } from '@/core/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

interface ResultCase {
  readonly exitCode?: number;
  readonly metadata?: Readonly<Record<string, unknown>>;
  readonly text: string;
}

/**
 * Verifies the configured value.
 *
 * @param item The item input.
 * @param result The result input.
 * @param text The text input.
 */
const verify = (
  item: Ro<ResultCase>,
  result: Ro<ToolResult>,
  text: (output: Ro<ToolResult>) => string,
): void => {
  expect(text(result)).toBe(item.text);
  if (typeof item.metadata !== 'undefined') {
    expect(result.metadata).toEqual(item.metadata);
  }
  if (typeof item.exitCode !== 'undefined') {
    expect(result.exitCode).toBe(item.exitCode);
  }
};

/**
 * Shared assertions for table-driven tool result cases.
 */
export const resultCaseSupport = { verify };
