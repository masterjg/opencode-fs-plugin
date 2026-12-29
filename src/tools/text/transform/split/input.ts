
/** Input for the split tool. */
export interface SplitInput {
  readonly additionalSuffix?: string;
  readonly bytes?: number;
  readonly input?: string;
  readonly lines?: number;
  readonly numeric?: boolean;
  readonly prefix?: string;
  readonly suffixLength?: number;
}
