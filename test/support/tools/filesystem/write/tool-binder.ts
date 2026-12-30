import type { BoundTool } from '@support/tool/bound-tool.js';
import { expect } from 'vitest';
import type { Ro } from '@/core/readonly/ro.js';
import { invoker as toolInvoker } from '@support/tool/invoker.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';
import type { Spec as ToolSpec } from '@/core/contracts/tool/spec.js';
import type { Fixture as WriteFixture } from '@support/tools/filesystem/write/fixture/fixture.js';

/**
 * Binds the configured value.
 *
 * @param fixture The fixture input.
 * @param tool The tool input.
 * @returns The resulting value.
 */
const bind = <I>(
  fixture: Ro<WriteFixture>,
  tool: Ro<ToolSpec<I>>,
): BoundTool<I> => ({
  /**
   * Handles the invoke operation.
   *
   * @param input The input argument.
   * @returns The resulting value.
   */
  invoke: async (input: Ro<I>): Promise<ToolResult> => await toolInvoker.invoke(
    tool,
    fixture,
    input,
  ),

  /**
   * Handles the rejects operation.
   *
   * @param input The input argument.
   * @param code The code input.
   */
  rejects: async (input: Ro<I>, code: string): Promise<void> => {
    await expect(toolInvoker.invoke(
      tool,
      fixture,
      input,
    )).rejects.toMatchObject({ code });
  },
});

/**
 * Binds write tool specifications to one writable test fixture.
 */
export const toolBinder = { bind };
