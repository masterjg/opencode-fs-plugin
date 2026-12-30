import type { Dirent, Stats } from 'node:fs';
import type { ResolvedTarget } from '@/core/sandbox/targets/resolved-target.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { ResolveOptions as SandboxResolveOptions } from '@/core/sandbox/workspace/resolve-options.js';

/**
 * Resolves targets and performs guarded metadata reads within a workspace.
 */
export interface Sandbox {
  readonly assertSafeToDelete: (full: string) => void;
  readonly boundaryFor: (full: string, kind: 'file' | 'directory') => string;
  readonly exists: (full: string) => Promise<boolean>;
  readonly isWithin: (candidate: string) => boolean;
  readonly lexicalRoot: string;
  readonly lstat: (full: string, label?: string) => Promise<Stats>;
  readonly readdir: (full: string) => Promise<Dirent[]>;
  readonly resolveExisting: (target: string, options?: Ro<SandboxResolveOptions>) => Promise<ResolvedTarget>;
  readonly resolveFollow: (target: string) => Promise<ResolvedTarget>;
  readonly resolveForCreate: (target: string) => Promise<ResolvedTarget>;
  readonly resolveForWrite: (target: string) => Promise<ResolvedTarget>;
  readonly resolveParent: (target: string) => Promise<ResolvedTarget>;
  readonly resource: (full: string) => string;
  readonly root: string;
  readonly rootSep: string;
  readonly stat: (full: string, label?: string) => Promise<Stats>;
}
