
/**
 * Input for the split tool.
 */
export interface Input {
  readonly additionalSuffix?: string;
  readonly bytes?: number;
  readonly input?: string;
  readonly lines?: number;
  readonly numeric?: boolean;
  readonly prefix?: string;
  readonly suffixLength?: number;
}
