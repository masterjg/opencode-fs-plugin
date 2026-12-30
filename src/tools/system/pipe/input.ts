import type { Input as PipeStageInput } from '@/tools/system/pipe/stage/input.js';

/**
 * Validated input for the pipe tool.
 */
export interface Input {
  readonly append?: boolean;
  readonly input?: string;
  readonly output?: string;
  readonly stages: readonly PipeStageInput[];
}
