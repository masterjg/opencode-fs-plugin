import type { Limiter as BaseLimiter } from '@/core/runtime/concurrency/limiter.js';

/**
 * Copy execution limiter abstraction compatible with runtime limiters.
 */
export type Limiter = BaseLimiter;
