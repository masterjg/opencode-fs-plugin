import type { Ro } from '@/core/support/readonly/ro.js';
import type { Result as ToolResult } from '@/core/contracts/tool/result.js';

/** Tool bound to one fixture with convenience rejection assertions. */
export interface BoundTool<I> {
  readonly invoke: (input: Ro<I>) => Promise<ToolResult>;
  readonly rejects: (input: Ro<I>, code: string) => Promise<void>;
}
