/**
 * Text content and metadata returned to the OpenCode tool runtime.
 */
export interface RenderedResult {
  readonly content: string;
  readonly metadata: Readonly<Record<string, unknown>>;
}
