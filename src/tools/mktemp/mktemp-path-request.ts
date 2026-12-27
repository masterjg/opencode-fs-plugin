/** Resolved inputs needed to create one unique temporary path. */
export interface MktempPathRequest {
  readonly dir: string;
  readonly directory: boolean;
  readonly prefix: string;
  readonly suffix: string | undefined;
  readonly tail: string;
}
