import type { DeepReadonly } from './deep-readonly.js';

/** Deeply readonly projection used for values crossing class boundaries. */
export type Ro<T> = DeepReadonly<T>;
