/** Input for the `ar` tool. */
export interface ArInput {
  readonly archive: string;
  readonly directory?: string;
  readonly members?: readonly string[];
  readonly mode: 'create' | 'list' | 'extract';
  readonly paths?: readonly string[];
}
