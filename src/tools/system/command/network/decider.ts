import type * as Procage from 'procage';
import type { Ro } from '@/core/support/readonly/ro.js';

/** Decides whether procage may open one proxied network flow. */
export type NetworkDecider = (flow: Ro<Procage.Flow>) => Promise<boolean>;
