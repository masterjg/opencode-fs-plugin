/** Parses optional plugin option arrays and entry strings. */
export interface OptionEntryParser {
  readonly entries: (raw: unknown, message: string) => readonly unknown[];
  readonly string: (value: unknown, option: string) => string;
}
