import { Digits } from '@/core/support/numbers/digits.js';
import { FactoryResultBuilder } from './factory-result-builder.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/** Builds newline-joined blocks with optional metadata override. */
export class BlockResultBuilder extends FactoryResultBuilder {
  private readonly zero: number = Digits.zero;

  public build(
    rows: readonly string[],
    metadata?: Ro<Record<string, unknown>>,
  ): ToolResult {
    const text: string = rows.length > this.zero ? `${rows.join('\n')}\n` : '';
    return this.results.text(text, metadata ?? { lines: rows.length });
  }
}
