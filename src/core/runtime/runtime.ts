/** Platform boundary for filesystem, environment, network, clock, and randomness access. */
export interface Runtime {
  readonly env: Readonly<Record<string, string | undefined>>;
  readonly fetch: typeof globalThis.fetch;
  readonly fs: typeof import('node:fs/promises');
  clearTimeout(handle: NodeJS.Timeout | undefined): void;
  homedir(): string;
  now(): number;
  randomBytes(size: number): Buffer;
  setTimeout(callback: () => void, ms?: number): NodeJS.Timeout;
  tmpdir(): string;
  umask(): number;
}
