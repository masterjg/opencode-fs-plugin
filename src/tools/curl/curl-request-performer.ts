import type { CurlPerformSetup } from './curl-perform-setup.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Performs one curl request from prepared state to delivered result. */
export interface CurlRequestPerformer {
  readonly perform: (ctx: Ro<RunContext>, setup: Ro<CurlPerformSetup>) => Promise<ToolResult>;
}
