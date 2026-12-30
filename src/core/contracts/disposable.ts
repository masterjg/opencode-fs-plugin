/**
 * Runnable cleanup handle with asynchronous disposal.
 */
export interface Disposable {
  readonly dispose: () => Promise<void>;
}
