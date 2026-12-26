/** Runnable cleanup contract returned by plugin setup. */
export interface PluginCleanup {
  readonly dispose: () => Promise<void>;
}
