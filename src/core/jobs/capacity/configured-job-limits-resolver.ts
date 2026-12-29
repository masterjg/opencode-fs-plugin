import { EIGHT } from '../../support/numbers/digits/eight.js';
import { FOUR } from '../../support/numbers/digits/four.js';
import type { Limits as JobLimits } from './limits.js';

import type { Options as JobManagerOptions } from '../manager/options.js';
import { KIBIBYTE } from '../../support/numbers/values/kibibyte.js';
import type { Ro } from '../../support/readonly/ro.js';
import { SIXTEEN } from '../../support/numbers/values/sixteen.js';
import { SIXTY } from '../../support/numbers/values/sixty.js';
import { THOUSAND } from '../../support/numbers/values/thousand.js';

const DEFAULT_LIMIT = EIGHT;
const DEFAULT_MAX_RESULT_BYTES = KIBIBYTE * KIBIBYTE;
const DEFAULT_NOW: () => number = Date.now;
const DEFAULT_RETAINED_LIMIT = SIXTEEN * FOUR;
const DEFAULT_TTL_MS = SIXTY * SIXTY * THOUSAND;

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
