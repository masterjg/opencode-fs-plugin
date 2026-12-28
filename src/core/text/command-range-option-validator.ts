import { FsError } from '@/core/support/errors/fs-error.js';

/** Validates mutually exclusive range options with a command-specific message. */
export class CommandRangeOptionValidator {
  private readonly command: string;

  public constructor(command: string) {
    this.command = command;
  }

  public assertLinesOrBytes(lines: number | undefined, bytes: number | undefined): void {
    if (typeof lines !== 'undefined' && typeof bytes !== 'undefined') {
      throw new FsError(`${this.command} accepts either lines or bytes, not both.`, 'invalid');
    }
  }
}
