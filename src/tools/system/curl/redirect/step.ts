/**
 * Next redirect request state derived from one hop.
 */
export interface Step {
  readonly body: string | undefined;
  readonly headers: Record<string, string>;
  readonly method: string;
  readonly next: URL;
}
