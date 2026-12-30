import type { FileMetadataReader } from '@/core/fs/paths/metadata/file-metadata-reader.js';
import { FsError } from '@/core/errors/fs-error.js';
import { GnuTimestampParser } from '@/tools/filesystem/create/touch/gnu-timestamp-parser.js';
import type { Ro } from '@/core/readonly/ro.js';
import type { RunContext } from '@/core/contracts/run-context.js';
import type { Runtime } from '@/core/runtime/runtime.js';
import { RuntimeService } from '@/core/runtime/runtime-service.js';
import { SequenceIndexes } from '@/core/sequence-indexes.js';
import { TimeUnits } from '@/core/time-units.js';
import type { Input as TouchInput } from '@/tools/filesystem/create/touch/input.js';
import type { Times as TouchTimes } from '@/tools/filesystem/create/touch/times.js';

/**
 * Parses touch date and GNU timestamp spellings and references.
 */
export class TimeParser extends RuntimeService {
  private readonly gnuTimestamp: GnuTimestampParser;

  private readonly metadata: Ro<FileMetadataReader>;

  /**
   * Creates the time parser instance.
   *
   * @param runtime The runtime input.
   * @param metadata The metadata input.
   */
  public constructor(runtime: Ro<Runtime>, metadata: Ro<FileMetadataReader>) {
    super(runtime);
    this.gnuTimestamp = new GnuTimestampParser(runtime);
    this.metadata = metadata;
  }

  /**
   * Parses the date.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  private static parseDate(value: string): Date {
    if (value.startsWith('@')) {
      const seconds: number = Number(value.slice(SequenceIndexes.next));
      if (!Number.isFinite(seconds)) {
        throw new FsError(`Invalid date: ${value}`, 'invalid');
      }
      return new Date(seconds * TimeUnits.millisecondsPerSecond);
    }
    const parsed: number = Date.parse(value);
    if (Number.isNaN(parsed)) {
      throw new FsError(`Invalid date: ${value}`, 'invalid');
    }
    return new Date(parsed);
  }

  /**
   * Handles the single operation.
   *
   * @param date The date input.
   * @returns The resulting value.
   */
  private static single(date: Ro<Date>): TouchTimes {
    return {
      atime: date,
      mtime: date,
    };
  }

  /**
   * Resolves the configured value.
   *
   * @param ctx The ctx input.
   * @param input The input argument.
   * @returns The resulting value.
   */
  public async resolve(ctx: Ro<RunContext>, input: Ro<TouchInput>): Promise<TouchTimes> {
    if (typeof input.reference !== 'undefined') {
      const stats = await this.metadata.referenceStats(
        ctx.sandbox,
        ctx.permission,
        input.reference,
      );
      return {
        atime: stats.atime,
        mtime: stats.mtime,
      };
    }
    if (typeof input.date !== 'undefined') {
      return TimeParser.single(TimeParser.parseDate(input.date));
    }
    if (typeof input.timestamp !== 'undefined') {
      return TimeParser.single(this.gnuTimestamp.parse(input.timestamp));
    }
    return TimeParser.single(new Date(this.runtime.now()));
  }
}
