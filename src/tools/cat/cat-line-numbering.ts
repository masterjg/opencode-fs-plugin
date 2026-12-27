/** Formats a cat line with its numeric prefix. */
export interface CatLineNumbering {
  readonly number: (text: string, count: number) => string;
}
