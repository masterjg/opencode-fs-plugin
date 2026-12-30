import type { BigIntStats, Stats } from 'node:fs';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { ExitCodes } from '@/core/exit-codes.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

const DIRECTORY_KIND = 'directory';

/**
 * Builds diff results and classifies operand boundary kinds.
 */
export class FormatDiff {
  private readonly directoryKind: 'directory' = DIRECTORY_KIND;

  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Returns the permission boundary kind for optional stats.
   *
   * @param stats The stats input.
   * @returns The resulting value.
   */
  public boundaryKind(stats: Ro<Stats | BigIntStats | undefined>): 'directory' | 'file' {
    return stats?.isDirectory() ?? false ? this.directoryKind : 'file';
  }

  /**
   * Builds a diff result with equality metadata and exit code.
   *
   * @param equal The equal input.
   * @param message The message input.
   * @returns The resulting value.
   */
  public result(equal: boolean, message: string = ''): ToolResult {
    return this.results.text(
      message,
      { differences: !equal },
      equal ? ExitCodes.success : ExitCodes.failure,
    );
  }
}
