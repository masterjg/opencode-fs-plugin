import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextResultBuilder } from './text-result-builder.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import { ZERO } from '@/core/support/numbers/zero.js';

/** Builds newline-joined blocks with optional metadata override. */
export class BlockResultBuilder implements TextResultBuilder {
  private readonly results: ResultFactory;

  private readonly zero: number = ZERO;

  public constructor(results: ResultFactory) {
    this.results = results;
  }

  public build(
    rows: readonly string[],
    metadata?: Ro<Record<string, unknown>>,
  ): ToolResult {
    const text: string = rows.length > this.zero ? `${rows.join('\n')}\n` : '';
    return this.results.text(text, metadata ?? { lines: rows.length });
  }
}
