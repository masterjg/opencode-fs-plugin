import { Digits } from '@/core/support/numbers/digits.js';
import { FsError } from '@/core/support/errors/fs-error.js';

const MINIMUM_PID = 2;

/** Rejects empty, protected, or non-integer kill target lists. */
export class TargetValidator {
  private readonly minimumPid: number = MINIMUM_PID;

  private readonly zero: number = Digits.zero;

  public validate(pids: readonly number[]): void {
    const invalid: boolean = pids.some(
      (pid: number): boolean => !Number.isInteger(pid) || pid < this.minimumPid,
    );
    if (pids.length === this.zero || invalid) {
      throw new FsError('Pid must be an integer of at least 2.', 'invalid');
    }
  }
}
