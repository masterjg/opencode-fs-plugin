/** Changes directory modes without following symlinks. */
export interface NoFollowModeChanger {
  readonly change: (full: string, mode: number) => Promise<void>;
}
