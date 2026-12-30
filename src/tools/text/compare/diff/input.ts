
/**
 * Input for the diff tool.
 */
export interface Input {
  readonly brief?: boolean;
  readonly exclude?: readonly string[];
  readonly ignoreCase?: boolean;
  readonly ignoreWhitespace?: boolean;
  readonly left: string;
  readonly recursive?: boolean;
  readonly right: string;
  readonly unified?: number;
}
