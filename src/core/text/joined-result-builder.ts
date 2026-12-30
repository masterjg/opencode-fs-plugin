import { FactoryResultBuilder } from '@/core/text/factory-result-builder.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Builds joined text results with a line count.
 */
export class JoinedResultBuilder extends FactoryResultBuilder {
  /**
   * Builds the configured value.
   *
   * @param rows The rows input.
   * @param metadata The metadata input.
   * @returns The resulting value.
   */
  public build(
    rows: readonly string[],
    metadata?: Ro<Record<string, unknown>>,
  ): ToolResult {
    return this.results.text(
      rows.join(''),
      metadata ?? { lines: rows.length },
    );
  }
}
