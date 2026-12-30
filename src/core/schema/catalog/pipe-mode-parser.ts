import { FsError } from '@/core/errors/fs-error.js';
import type { PipeMode } from '@/core/contracts/pipe-mode.js';

/**
 * Parses catalog tool pipe modes from JSON schema values.
 */
export class PipeModeParser {
  /**
   * Handles the pipe mode operation.
   *
   * @param value The value input.
   * @returns The resulting value.
   */
  public static parse(value: string | boolean): PipeMode {
    if (value === false) {
      return false;
    }
    if (value === 'source' || value === 'filter' || value === 'sink') {
      return value;
    }
    throw new FsError(`Unknown tool pipe mode: ${String(value)}`, 'invalid');
  }
}
