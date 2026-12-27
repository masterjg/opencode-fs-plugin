import type { Buf } from '@/core/support/readonly/buf.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Encodes binary input as wrapped base64 text. */
export interface Base64Encoding {
  readonly encode: (data: Buf, wrap: number) => ToolResult;
}
