/** Input for the tail tool. */
export interface TailInput {
  readonly bytes?: number;
  readonly follow?: boolean;
  readonly fromStart?: boolean;
  readonly intervalMs?: number;
  readonly lines?: number;
  readonly maxBytes?: number;
  readonly paths?: readonly string[];
  readonly quiet?: boolean;
  readonly timeoutMs?: number;
  readonly verbose?: boolean;
}
