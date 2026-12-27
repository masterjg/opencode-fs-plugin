import type { PipeMode } from '@/core/contracts/pipe-mode.js';

/** Static metadata carried by a tool specification. */
export interface ToolMetadata {
  readonly description: string;
  readonly mutates: boolean;
  readonly name: string;
  readonly pipeable: PipeMode;
}
