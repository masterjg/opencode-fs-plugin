import { ByteUnits } from '@/core/byte-units.js';
import type { Limits as JobLimits } from '@/core/jobs/capacity/limits.js';
import type { Options as JobManagerOptions } from '@/core/jobs/manager/options.js';
import type { Ro } from '@/core/readonly/ro.js';
import { TimeUnits } from '@/core/time-units.js';

const DEFAULT_CONCURRENT_JOB_LIMIT: number = 8;

const DEFAULT_MAX_RESULT_BYTES: number = ByteUnits.bytesPerMebibyte;

const DEFAULT_NOW: () => number = Date.now;

const DEFAULT_RETAINED_JOB_LIMIT: number = 64;

const DEFAULT_TTL_MS: number = TimeUnits.millisecondsPerHour;

/**
 * Resolves job limits from options with bounded default settings.
 */
export class ConfiguredJobLimitsResolver {
  private readonly defaultConcurrentJobLimit: number = DEFAULT_CONCURRENT_JOB_LIMIT;

  private readonly defaultMaxResultBytes: number = DEFAULT_MAX_RESULT_BYTES;

  private readonly defaultNow: () => number = DEFAULT_NOW;

  private readonly defaultRetainedJobLimit: number = DEFAULT_RETAINED_JOB_LIMIT;

  private readonly defaultTtlMs: number = DEFAULT_TTL_MS;

  /**
   * Resolves the configured value.
   *
   * @param options The options input.
   * @returns The resulting value.
   */
  public resolve(options: Ro<JobManagerOptions> = {}): JobLimits {
    return {
      limit: options.limit ?? this.defaultConcurrentJobLimit,
      maxResultBytes: options.maxResultBytes ?? this.defaultMaxResultBytes,
      now: options.now ?? this.defaultNow,
      retainedLimit: options.retainedLimit ?? this.defaultRetainedJobLimit,
      ttlMs: options.ttlMs ?? this.defaultTtlMs,
    };
  }
}
