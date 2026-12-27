import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';
import type { TransformRequest } from './transform-request.js';

/** Runs a complete gzip-style transform request. */
export interface GzipTransformRunning {
  readonly run: (
    ctx: Ro<RunContext>,
    request: Ro<TransformRequest>,
  ) => Promise<ToolResult>;
}
