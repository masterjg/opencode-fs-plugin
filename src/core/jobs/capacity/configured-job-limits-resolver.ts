import { Digits } from '@/core/support/numbers/digits.js';
import type { Limits as JobLimits } from './limits.js';
import type { Options as JobManagerOptions } from '../manager/options.js';
import type { Ro } from '../../support/readonly/ro.js';
import { Values } from '@/core/support/numbers/values.js';

const DEFAULT_LIMIT = Digits.eight;
const DEFAULT_MAX_RESULT_BYTES = Values.kibibyte * Values.kibibyte;
const DEFAULT_NOW: () => number = Date.now;
const DEFAULT_RETAINED_LIMIT = Values.sixteen * Digits.four;
const DEFAULT_TTL_MS = Values.sixty * Values.sixty * Values.thousand;

/** Resolves job limits from options with bounded default settings. */
export class ConfiguredJobLimitsResolver {
  private readonly defaultLimit: number = DEFAULT_LIMIT;

  private readonly defaultMaxResultBytes: number = DEFAULT_MAX_RESULT_BYTES;

  private readonly defaultNow: () => number = DEFAULT_NOW;

  private readonly defaultRetainedLimit: number = DEFAULT_RETAINED_LIMIT;

  private readonly defaultTtlMs: number = DEFAULT_TTL_MS;

  public resolve(options: Ro<JobManagerOptions> = {}): JobLimits {
    return {
      limit: options.limit ?? this.defaultLimit,
      maxResultBytes: options.maxResultBytes ?? this.defaultMaxResultBytes,
      now: options.now ?? this.defaultNow,
      retainedLimit: options.retainedLimit ?? this.defaultRetainedLimit,
      ttlMs: options.ttlMs ?? this.defaultTtlMs,
    };
  }
}
