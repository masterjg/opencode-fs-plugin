import type { PathsInput } from '@/core/input/paths-input.js';

/**
 * Input for the tr tool.
 */
export interface Input extends PathsInput {
  readonly complement?: boolean;
  readonly delete?: boolean;
  readonly set1: string;
  readonly set2?: string;
  readonly squeeze?: boolean;
}
