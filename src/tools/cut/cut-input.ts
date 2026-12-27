/** Input for the cut tool. */
export interface CutInput {
  readonly bytes?: string;
  readonly characters?: string;
  readonly complement?: boolean;
  readonly delimiter?: string;
  readonly fields?: string;
  readonly onlyDelimited?: boolean;
  readonly outputDelimiter?: string;
  readonly paths?: readonly string[];
}
