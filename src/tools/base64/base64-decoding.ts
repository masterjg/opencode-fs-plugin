import type { Buf } from '@/core/support/readonly/buf.js';
import type { ToolResult } from '@/core/contracts/tool-result.js';

/** Decodes base64 text into raw bytes. */
export interface Base64Decoding {
  readonly decode: (data: Buf, ignoreGarbage: boolean) => ToolResult;
}
