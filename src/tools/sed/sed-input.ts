/** Input for the sed tool. */
export interface SedInput {
  readonly expression?: string;
  readonly expressions?: string[];
  readonly extendedRegexp?: boolean;
  readonly inPlace?: boolean;
  readonly path?: string;
  readonly paths?: string[];
  readonly quiet?: boolean;
  readonly script?: string;
}
