/** Input for the wc tool. */
export interface WcInput {
  readonly bytes?: boolean;
  readonly chars?: boolean;
  readonly lines?: boolean;
  readonly maxLineLength?: boolean;
  readonly paths?: string[];
  readonly words?: boolean;
}
