import { FsError } from '@/core/errors/fs-error.js';

/**
 * Validates mutually exclusive range options with a command-specific message.
 */
export class CommandRangeOptionValidator {
  private readonly command: string;

  /**
   * Creates the command range option validator instance.
   *
   * @param command The command input.
   */
  public constructor(command: string) {
    this.command = command;
  }

  /**
   * Asserts the lines or bytes.
   *
   * @param lines The lines input.
   * @param bytes The bytes input.
   */
  public assertLinesOrBytes(lines: number | undefined, bytes: number | undefined): void {
    if (typeof lines !== 'undefined' && typeof bytes !== 'undefined') {
      throw new FsError(`${this.command} accepts either lines or bytes, not both.`, 'invalid');
    }
  }
}
