import type { AnyTool } from './any-tool.js';
import type { Ro } from '../support/readonly/ro.js';

/** Registers a tool definition with the host tool registry. */
export interface ToolRegistrar {
  register: (tool: Ro<AnyTool>) => void;
}
