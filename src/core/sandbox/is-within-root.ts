import type { Ro } from '../support/readonly/ro.js';
import type { SandboxRoots } from './sandbox-roots.js';

/** Reports whether a candidate path is the root or lies below it lexically. */
export const isWithinRoot = function isWithinRoot(sandbox: Ro<SandboxRoots>, candidate: string): boolean {
  return candidate === sandbox.root || candidate.startsWith(sandbox.rootSep);
};
