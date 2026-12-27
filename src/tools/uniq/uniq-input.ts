/** Input for the uniq tool. */
export interface UniqInput {
  readonly count?: boolean;
  readonly ignoreCase?: boolean;
  readonly paths?: string[];
  readonly repeated?: boolean;
  readonly skipChars?: number;
  readonly skipFields?: number;
  readonly uniqueOnly?: boolean;
}
