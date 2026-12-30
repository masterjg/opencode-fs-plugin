/**
 * Redirect state tracked between curl hops.
 */
export interface Cursor {
  readonly body: string | undefined;
  readonly current: URL;
  readonly headers: Record<string, string>;
  readonly method: string;
  readonly redirects: number;
}
