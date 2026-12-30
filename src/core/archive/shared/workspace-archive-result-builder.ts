
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Builds archive results with optional newline-separated member listing.
 */
export class WorkspaceArchiveResultBuilder {
  private readonly results: BufferResultFactory;

  /**
   * Creates the workspace archive result builder instance.
   *
   * @param results The results input.
   */
  public constructor(results: BufferResultFactory = new BufferResultFactory()) {
    this.results = results;
  }

  /**
   * Builds the configured value.
   *
   * @param archive The archive input.
   * @param names The names input.
   * @param list The list input.
   * @returns The resulting value.
   */
  public build(
    archive: string,
    names: Ro<readonly string[]>,
    list: boolean = false,
  ): ToolResult {
    const text: string = list
      ? names.map((name: string): string => `${name}\n`).join('')
      : '';
    return this.results.text(text, { archive, members: names });
  }
}
