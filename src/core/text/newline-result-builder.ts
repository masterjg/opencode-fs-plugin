import { FactoryResultBuilder } from '@/core/text/factory-result-builder.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Builds newline-terminated text results with a line count.
 */
export class NewlineResultBuilder extends FactoryResultBuilder {
  /**
   * Builds the configured value.
   *
   * @param rows The rows input.
   * @returns The resulting value.
   */
  public build(rows: readonly string[]): ToolResult {
    const text: string = rows.map((row: string): string => `${row}\n`).join('');
    return this.results.text(text, { lines: rows.length });
  }
}
