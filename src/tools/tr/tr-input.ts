/** Input for the tr tool. */
export interface TrInput {
  readonly complement?: boolean;
  readonly delete?: boolean;
  readonly paths?: readonly string[];
  readonly set1: string;
  readonly set2?: string;
  readonly squeeze?: boolean;
}
