/** Parsed sort key range and modifiers. */
export interface SortKeySpec {
  readonly endChar?: number;
  readonly endField?: number;
  readonly modifiers: ReadonlySet<string>;
  readonly startChar?: number;
  readonly startField: number;
}
