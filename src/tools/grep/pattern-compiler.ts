/** Compiles regular expression source into a usable expression. */
export interface PatternCompiler {
  readonly compile: (pattern: string, flags: string) => RegExp;
}
