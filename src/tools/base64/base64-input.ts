/** Input for the base64 tool. */
export interface Base64Input {
  readonly decode?: boolean;
  readonly ignoreGarbage?: boolean;
  readonly paths?: readonly string[];
  readonly wrap?: number;
}
