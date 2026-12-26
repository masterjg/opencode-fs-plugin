/** Parses env-file text into validated environment entries. */
export interface EnvFileParser {
  readonly parse: (text: string, label: string) => Readonly<Record<string, string>>;
}
