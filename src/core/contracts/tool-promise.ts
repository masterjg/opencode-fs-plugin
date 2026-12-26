import type { ToolResult } from './tool-result.js';

/** Promise returned by a tool invocation. */
export type ToolPromise = Promise<ToolResult>;
