import { CollectionSizes } from '@/core/collection-sizes.js';
import { FactoryResultBuilder } from '@/core/text/factory-result-builder.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Builds newline-joined blocks with optional metadata override.
 */
export class BlockResultBuilder extends FactoryResultBuilder {
  /**
   * Builds the configured value.
   *
   * @param rows The rows input.
   * @param metadata The metadata input.
   * @returns The resulting value.
   */
  public build(rows: readonly string[], metadata?: Ro<Record<string, unknown>>): ToolResult {
    const text: string = rows.length > CollectionSizes.empty ? `${rows.join('\n')}\n` : '';
    return this.results.text(text, metadata ?? { lines: rows.length });
  }
}
