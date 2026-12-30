import { expect } from 'vitest';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';
import type { Ro } from '@/core/readonly/ro.js';

interface ToolMetadataSource {
  readonly description: string;
  readonly mutates: boolean;
  readonly name: string;
  readonly pipeable: PipeMode;
  readonly schema: unknown;
}

/**
 * Asserts the configured value.
 *
 * @param tool The tool input.
 * @param name The name input.
 * @param mutates The mutates input.
 * @param pipeable The pipeable input.
 * @param description The description input.
 */
const assert = (
  tool: Ro<ToolMetadataSource>,
  name: string,
  mutates: boolean,
  pipeable: PipeMode,
  description?: string,
): void => {
  expect(tool.name).toBe(name);
  expect(tool.mutates).toBe(mutates);
  expect(tool.pipeable).toBe(pipeable);
  expect(tool.description).toBeTypeOf('string');
  if (typeof description === 'string') {
    expect(tool.description).toContain(description);
  }
  expect(tool.schema).toBeDefined();
  expect(tool.schema).toMatchObject({ type: 'object' });
};

/**
 * Shared tool metadata assertions for fs tool tests.
 */
export const metadataSupport = { assert };
