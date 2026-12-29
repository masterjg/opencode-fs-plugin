/** Minimal root metadata shared by sandbox resolution helpers. */
export interface SandboxRoots {
  readonly lexicalRoot: string;
  readonly root: string;
  readonly rootSep: string;
}
