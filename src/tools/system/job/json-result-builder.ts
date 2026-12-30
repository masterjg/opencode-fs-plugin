import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import { JsonFormatting } from '@/tools/system/shared/json-formatting.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/**
 * Job result builder producing pretty-printed JSON or raw text results.
 */
export class JsonResultBuilder {
  private readonly results: BufferResultFactory = new BufferResultFactory();

  /**
   * Handles the json operation.
   *
   * @param value The value input.
   * @param metadata The metadata input.
   * @returns The resulting value.
   */
  public json(value: object, metadata: Ro<Record<string, unknown>>): ToolResult {
    return this.results.text(JSON.stringify(
      value,
      null,
      JsonFormatting.prettyIndent,
    ), metadata);
  }

  /**
   * Handles the text operation.
   *
   * @param content The content input.
   * @param metadata The metadata input.
   * @returns The resulting value.
   */
  public text(content: string, metadata: Ro<Record<string, unknown>>): ToolResult {
    return this.results.text(content, metadata);
  }
}
