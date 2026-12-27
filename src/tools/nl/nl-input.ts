/** Input for the nl tool. */
export interface NlInput {
  readonly all?: boolean;
  readonly paths?: readonly string[];
  readonly separator?: string;
  readonly start?: number;
  readonly width?: number;
}
