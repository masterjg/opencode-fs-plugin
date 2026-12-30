
/**
 * Input for the dd tool.
 */
export interface Input {
  readonly blockSize?: number;
  readonly count?: number;
  readonly input?: string;
  readonly output?: string;
  readonly seek?: number;
  readonly skip?: number;
  readonly status?: boolean;
}
