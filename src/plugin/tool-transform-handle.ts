/** Disposable handle returned after host tool registration. */
export interface ToolTransformHandle {
  readonly dispose: () => Promise<void>;
}
