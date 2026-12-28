import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { TextResultBuilder } from './text-result-builder.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Base text result builder backed by an injected result factory. */
export abstract class FactoryResultBuilder implements TextResultBuilder {
  protected readonly results: ResultFactory;

  public constructor(results: ResultFactory) {
    this.results = results;
  }

  public abstract build(
    rows: readonly string[],
    metadata?: Ro<Record<string, unknown>>,
  ): ToolResult;
}
