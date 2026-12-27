import type { FindNewerXY } from './find-newer-xy.js';

/** Compiled find predicates and reference facts shared by matchers. */
export interface FindPatterns {
  readonly fstype?: string | undefined;
  readonly fstypeCache: Map<string, string>;
  readonly gid?: number | null | undefined;
  readonly ilnameMatch?: ((value: string) => boolean) | undefined;
  readonly inameMatch?: ((value: string) => boolean) | undefined;
  readonly iregex?: RegExp | undefined;
  readonly lnameMatch?: ((value: string) => boolean) | undefined;
  readonly nameMatch?: ((value: string) => boolean) | undefined;
  readonly newer?: number | undefined;
  readonly newerXY?: FindNewerXY | undefined;
  readonly pathMatch?: ((value: string) => boolean) | undefined;
  readonly regex?: RegExp | undefined;
  readonly samefile?: { readonly dev: number; readonly ino: number } | undefined;
  readonly uid?: number | null | undefined;
}
