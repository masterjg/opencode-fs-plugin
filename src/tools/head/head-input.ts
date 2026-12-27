/** Input for the head tool. */
export interface HeadInput {
  readonly bytes?: number;
  readonly lines?: number;
  readonly paths?: readonly string[];
  readonly quiet?: boolean;
  readonly skip?: number;
  readonly verbose?: boolean;
}
