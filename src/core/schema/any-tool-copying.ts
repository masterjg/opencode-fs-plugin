import type { AnyTool } from '../contracts/any-tool.js';
import type { Ro } from '../support/readonly/ro.js';

/** Copies a tool specification with a fresh mutable schema. */
export interface AnyToolCopying {
  readonly copy: (tool: Ro<AnyTool>) => AnyTool;
}
