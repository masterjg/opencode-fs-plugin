import type { ArchiveResultBuilding } from './archive-result-building.js';
import { BufferResultFactory } from '@/core/execution/buffer-result-factory.js';
import type { ResultFactory } from '@/core/execution/result-factory.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Builds archive results with optional newline-separated member listing. */
export class WorkspaceArchiveResultBuilder implements ArchiveResultBuilding {
  private readonly results: Ro<ResultFactory>;

  public constructor(results: Ro<ResultFactory> = new BufferResultFactory()) {
    this.results = results;
  }

  public build(
    archive: string,
    names: Ro<readonly string[]>,
    list: boolean = false,
  ): ToolResult {
    const text: string = list
      ? names.map((name: string): string => `${name}\n`).join('')
      : '';
    return this.results.text(text, { archive, members: names });
  }
}
