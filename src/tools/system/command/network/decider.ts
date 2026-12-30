import type * as Procage from 'procage';
import type { Ro } from '@/core/readonly/ro.js';

/**
 * Decides whether procage may open one proxied network flow.
 */
export type Decider = (flow: Ro<Procage.Flow>) => Promise<boolean>;
