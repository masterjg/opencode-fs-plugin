import * as path from 'node:path';
import { assertTarget } from './assert-target.js';
import type { Ro } from '../support/readonly/ro.js';
import type { SandboxRoots } from './sandbox-roots.js';

/** Resolves a caller-supplied target lexically against the sandbox root. */
export const absoluteFor = function absoluteFor(sandbox: Ro<SandboxRoots>, target: string): string {
  assertTarget(target);
  return path.resolve(sandbox.root, target);
};
