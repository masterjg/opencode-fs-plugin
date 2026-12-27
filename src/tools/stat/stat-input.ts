/** Input for the stat tool, including path aliases and formatting flags. */
export interface StatInput {
  readonly filesystem?: boolean;
  readonly follow?: boolean;
  readonly format?: string;
  readonly path?: string;
  readonly paths?: readonly string[];
  readonly terse?: boolean;
}
