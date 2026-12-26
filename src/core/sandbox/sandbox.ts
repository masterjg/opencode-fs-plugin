import type { Dirent, Stats } from 'node:fs';
import type { ResolvedTarget } from './resolved-target.js';
import type { ResolveOptions } from './resolve-options.js';
import type { Ro } from '../support/readonly/ro.js';

/** Resolves targets and performs guarded metadata reads within a workspace. */
export interface Sandbox {
  readonly lexicalRoot: string;
  readonly root: string;
  readonly rootSep: string;
  assertSafeToDelete(full: string): void;
  boundaryFor(full: string, kind: 'file' | 'directory'): string;
  exists(full: string): Promise<boolean>;
  isWithin(candidate: string): boolean;
  lstat(full: string, label?: string): Promise<Stats>;
  readdir(full: string): Promise<Dirent[]>;
  resolveExisting(target: string, options?: Ro<ResolveOptions>): Promise<ResolvedTarget>;
  resolveFollow(target: string): Promise<ResolvedTarget>;
  resolveForCreate(target: string): Promise<ResolvedTarget>;
  resolveForWrite(target: string): Promise<ResolvedTarget>;
  resolveParent(target: string): Promise<ResolvedTarget>;
  resource(full: string): string;
  stat(full: string, label?: string): Promise<Stats>;
}
