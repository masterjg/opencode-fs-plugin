import type * as Procage from 'procage';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Decides whether procage may open one path the policy does not grant. */
export type PathDecider = (open: Ro<Procage.PathRequest>) => Promise<boolean>;
