/** Naming options for split output chunks. */
export interface SplitOptions {
  readonly additional: string;
  readonly numeric: boolean;
  readonly prefix: string;
  readonly suffixLength: number;
}
