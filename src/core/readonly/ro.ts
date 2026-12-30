import type { DeepReadonly } from '@/core/readonly/deep-readonly.js';

/**
 * Deeply readonly projection used for values crossing class boundaries.
 */
export type Ro<T> = DeepReadonly<T>;
