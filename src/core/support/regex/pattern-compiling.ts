/** Compiles regular expression source into a usable expression. */
export interface PatternCompiling {
  readonly compile: (pattern: string, flags: string) => RegExp;
}
