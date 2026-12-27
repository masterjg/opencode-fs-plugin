import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextResultBuilder } from './text-result-builder.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Builds joined text results with a line count. */
export class JoinedResultBuilder implements TextResultBuilder {
  private readonly results: ResultFactory;

  public constructor(results: ResultFactory) {
    this.results = results;
  }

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
