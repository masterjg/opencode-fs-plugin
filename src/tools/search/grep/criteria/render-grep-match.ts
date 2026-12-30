import type { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { CollectionSizes } from '@/core/collection-sizes.js';
import { ExitCodes } from '@/core/exit-codes.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Renders aggregated grep lines into a newline-terminated tool result.
 */
export class RenderGrepMatch {
  private readonly results: BufferResultFactory;

  /**
   * Creates a renderer backed by the supplied result factory.
   *
   * @param results The results input.
   */
  public constructor(results: BufferResultFactory) {
    this.results = results;
  }

  /**
   * Renders the empty result used when paths resolve to no targets.
   *
   * @returns The resulting value.
   */
  public empty(): ToolResult {
    return this.results.text(
      '',
      { files: CollectionSizes.empty, matched: false },
      ExitCodes.failure,
    );
  }

  /**
   * Renders matched output lines and match metadata.
   *
   * @param lines The lines input.
   * @param files The files input.
   * @param matched The matched input.
   * @returns The resulting value.
   */
  public render(lines: readonly string[], files: number, matched: boolean): ToolResult {
    const text: string = lines.map((line: string): string => `${line}\n`).join('');
    return this.results.text(
      text,
      { files, matched },
      matched ? ExitCodes.success : ExitCodes.failure,
    );
  }
}
