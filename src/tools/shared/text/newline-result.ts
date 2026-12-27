import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { TextResultBuilder } from './text-result-builder.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Builds newline-terminated text results with a line count. */
export class NewlineResultBuilder implements TextResultBuilder {
  private readonly results: ResultFactory;

  public constructor(results: ResultFactory) {
    this.results = results;
  }

  public build(rows: readonly string[]): ToolResult {
    const text: string = rows.map((row: string): string => `${row}\n`).join('');
    return this.results.text(text, { lines: rows.length });
  }
}
