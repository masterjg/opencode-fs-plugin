import type { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';

import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/** Base text result builder backed by an injected result factory. */
export abstract class FactoryResultBuilder {
  protected readonly results: BufferResultFactory;

  public constructor(results: BufferResultFactory) {
    this.results = results;
  }

  public abstract build(
    rows: readonly string[],
    metadata?: Ro<Record<string, unknown>>,
  ): ToolResult;
}
