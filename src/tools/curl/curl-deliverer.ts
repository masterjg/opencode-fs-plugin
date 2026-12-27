import type { CurlDeliveryRequest } from './curl-delivery-request.js';
import type { Ro } from '@/core/support/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Delivers a curl response as buffered stdout or a downloaded file. */
export interface CurlDeliverer {
  readonly deliver: (ctx: Ro<RunContext>, request: Ro<CurlDeliveryRequest>) => Promise<ToolResult>;
}
