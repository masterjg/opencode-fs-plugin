
/**
 * Validated input for the background job control tool.
 */
export interface Input {
  readonly cancel?: boolean;
  readonly id?: string;
  readonly list?: boolean;
  readonly timeoutMs?: number;
  readonly wait?: boolean;
}
